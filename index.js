require("dotenv").config();
const {
  Client,
  GatewayIntentBits,
  Partials,
  REST,
  Routes,
  SlashCommandBuilder,
} = require("discord.js");
const sqlite3 = require("sqlite3").verbose();

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildInvites,
  ],
});

const db = new sqlite3.Database("points.db");

/* DB */
db.run(`CREATE TABLE IF NOT EXISTS users (
  userId TEXT PRIMARY KEY,
  points INTEGER DEFAULT 0,
  warned INTEGER DEFAULT 0
)`);

/* INVITES CACHE */
const invites = new Map();

/* INIT INVITES */
async function loadInvites() {
  const guild = client.guilds.cache.first();
  if (!guild) return;

  const invs = await guild.invites.fetch();
  invites.set(
    guild.id,
    new Map(invs.map((i) => [i.code, i.uses]))
  );
}

/* ADD POINTS */
function addPoints(userId, amount) {
  db.run(
    `INSERT INTO users (userId, points, warned) VALUES (?, 0, 0)
     ON CONFLICT(userId) DO NOTHING`,
    [userId]
  );

  db.run(`UPDATE users SET points = points + ? WHERE userId = ?`, [
    amount,
    userId,
  ]);
}

/* MESSAGE POINTS */
client.on("messageCreate", (msg) => {
  if (msg.author.bot) return;

  let points = 1;

  if (msg.attachments.size > 0) points += 5;
  if (msg.content.includes("http")) points += 5;

  addPoints(msg.author.id, points);
});

/* INVITE TRACKING */
client.on("guildMemberAdd", async (member) => {
  const guildInvites = await member.guild.invites.fetch();
  const oldInvites = invites.get(member.guild.id);

  const used = guildInvites.find(
    (i) => oldInvites.get(i.code) < i.uses
  );

  if (used && used.inviter) {
    addPoints(used.inviter.id, 10);
  }

  invites.set(
    member.guild.id,
    new Map(guildInvites.map((i) => [i.code, i.uses]))
  );
});

/* SLASH COMMANDS */
const commands = [
  
  new SlashCommandBuilder()
    .setName("leaderboard")
    .setDescription("Top felhasználók"),
].map((c) => c.toJSON());


new SlashCommandBuilder()
  .setName("pontok")
  .setDescription("Megmutatja a pontjaid")
  .addUserOption(option =>
    option
      .setName("user")
      .setDescription("Kinek nézd meg a pontjait?")
      .setRequired(false)
  ),


/* REGISTER COMMANDS */
client.once("ready", async () => {
  console.log(`Bejelentkezve: ${client.user.tag}`);

  const guild = client.guilds.cache.first();
  if (!guild) return;

  const rest = new REST({ version: "10" }).setToken(process.env.TOKEN);

  await rest.put(
    Routes.applicationGuildCommands(client.user.id, guild.id),
    { body: commands }
  );

  await loadInvites();

  setInterval(monthlyCheck, 1000 * 60 * 60 * 24); // napi check
});

/* COMMAND HANDLER */
client.on("interactionCreate", async (i) => {
  if (!i.isChatInputCommand()) return;

  if (i.commandName === "pontok") {
  const target = i.options.getUser("user") || i.user;

  db.get(
    `SELECT points FROM users WHERE userId = ?`,
    [target.id],
    (err, row) => {
      const pts = row?.points || 0;

      i.reply({
        content: `💰 **${target.username}** pontjai: **${pts}**`,
        ephemeral: true,
      });
    }
  );
}
  

  if (i.commandName === "leaderboard") {
    db.all(
      `SELECT userId, points FROM users ORDER BY points DESC LIMIT 10`,
      [],
      (err, rows) => {
        let text = "🏆 Leaderboard:\n";
        rows.forEach((r, i) => {
          text += `${i + 1}. <@${r.userId}> - ${r.points}\n`;
        });
        i.reply(text);
      }
    );
  }
});

/* MONTHLY SYSTEM (PRO VERSION) */
function monthlyCheck() {
  const now = new Date();
  const isLastDay = new Date(now.getTime() + 86400000).getDate() === 1;

  if (!isLastDay) return;

  db.all(`SELECT * FROM users`, [], (err, rows) => {
    if (err) return;

    const guild = client.guilds.cache.first();

    rows.forEach((u) => {
      if (u.points < 10 && u.warned === 0) {
        db.run(`UPDATE users SET warned = 1 WHERE userId = ?`, [u.userId]);
      } else if (u.points < 10 && u.warned === 1) {
        guild.members.ban(u.userId).catch(() => {});
      }

      db.run(`UPDATE users SET points = 0 WHERE userId = ?`, [
        u.userId,
      ]);
    });
  });
}

client.login(process.env.TOKEN);