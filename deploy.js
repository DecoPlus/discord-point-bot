require("dotenv").config();
const { REST, Routes, SlashCommandBuilder } = require("discord.js");

const commands = [
  new SlashCommandBuilder()
    .setName("pontok")
    .setDescription("Megmutatja a pontjaid")
    .addUserOption(o =>
      o.setName("user").setDescription("más user").setRequired(false)
    ),

  new SlashCommandBuilder()
    .setName("leaderboard")
    .setDescription("Top lista"),
].map(c => c.toJSON());

const rest = new REST({ version: "10" }).setToken(process.env.TOKEN);

(async () => {
  try {
    console.log("Parancsok feltöltése...");

    await rest.put(
      Routes.applicationCommands("1517938471124336732"),
      { body: commands }
    );

    console.log("KÉSZ ✔");
  } catch (err) {
    console.error(err);
  }
})();