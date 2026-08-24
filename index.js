require('dotenv').config();
const { Client, GatewayIntentBits, REST, Routes, SlashCommandBuilder } = require('discord.js');

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildVoiceStates,
        GatewayIntentBits.GuildMembers
    ]
});

const activeTimers = new Map();

function parseTime(timeStr) {
    const regex = /(?:(\d+)h)?(?:(\d+)m)?/;
    const match = timeStr.toLowerCase().match(regex);
    
    if (!match || (!match[1] && !match[2])) return null;

    let ms = 0;
    if (match[1]) ms += parseInt(match[1]) * 60 * 60 * 1000;
    if (match[2]) ms += parseInt(match[2]) * 60 * 1000;
    
    return ms;
}

const commands = [
    new SlashCommandBuilder()
        .setName('vcmonitor')
        .setDescription('Monitor the current VC and kick everyone after a specified time')
        .addStringOption(option => 
            option.setName('time')
                .setDescription('Time until kick (e.g., 30m, 4h, 3h30m)')
                .setRequired(true)
        ),
    new SlashCommandBuilder()
        .setName('vcstatus')
        .setDescription('Check the status of the current VC monitor'),
    new SlashCommandBuilder()
        .setName('vccancel')
        .setDescription('Cancel the active VC monitor in this server')
].map(command => command.toJSON());

client.once('ready', async () => {
    console.log(`Logged in as ${client.user.tag}!`);
    
    try {
        console.log('Started refreshing application (/) commands.');
        const rest = new REST({ version: '10' }).setToken(process.env.TOKEN);
        await rest.put(
            Routes.applicationCommands(client.user.id),
            { body: commands },
        );
        console.log('Successfully reloaded application (/) commands globally.');
    } catch (error) {
        console.error('Error registering commands:', error);
    }
});

client.on('interactionCreate', async interaction => {
    if (!interaction.isChatInputCommand()) return;

    const { commandName, guildId } = interaction;

    if (commandName === 'vcmonitor') {
        const timeInput = interaction.options.getString('time');
        const ms = parseTime(timeInput);

        if (!ms) {
            return interaction.reply({ content: 'Invalid time format. Please use formats like 30m, 4h, or 3h30m.', ephemeral: true });
        }

        const member = await interaction.guild.members.fetch(interaction.user.id);
        const voiceChannel = member.voice.channel;

        if (!voiceChannel) {
            return interaction.reply({ content: 'You must be in a Voice Channel to use this command.', ephemeral: true });
        }

        if (activeTimers.has(guildId)) {
            clearTimeout(activeTimers.get(guildId).timeoutId);
        }

        const kickTime = Date.now() + ms;
        const unixTimestamp = Math.floor(kickTime / 1000);

        const timeoutId = setTimeout(async () => {
            try {
                const channel = await interaction.guild.channels.fetch(voiceChannel.id);
                if (channel && channel.isVoiceBased()) {
                    for (const [memberId, vcMember] of channel.members) {
                        try {
                            await vcMember.voice.disconnect();
                        } catch (err) {
                            console.error(`Failed to kick member ${memberId}:`, err);
                        }
                    }
                }
            } catch (err) {
                console.error('Error during execution of VC kick:', err);
            } finally {
                activeTimers.delete(guildId);
            }
        }, ms);

        activeTimers.set(guildId, {
            channelId: voiceChannel.id,
            channelName: voiceChannel.name,
            timeoutId: timeoutId,
            kickTime: kickTime
        });

        await interaction.reply(`Monitoring Started.\nTarget: ${voiceChannel.name}\nI will kick all the users at <t:${unixTimestamp}:f> (<t:${unixTimestamp}:R>).`);
    } 
    
    else if (commandName === 'vcstatus') {
        if (!activeTimers.has(guildId)) {
            return interaction.reply({ content: 'There is no active VC monitor in this server.', ephemeral: true });
        }

        const timerInfo = activeTimers.get(guildId);
        const unixTimestamp = Math.floor(timerInfo.kickTime / 1000);
        await interaction.reply(`Current Status\nMonitoring: ${timerInfo.channelName}\nKicking users at <t:${unixTimestamp}:f> (<t:${unixTimestamp}:R>).`);
    } 
    
    else if (commandName === 'vccancel') {
        if (!activeTimers.has(guildId)) {
            return interaction.reply({ content: 'There is no active VC monitor to cancel.', ephemeral: true });
        }

        clearTimeout(activeTimers.get(guildId).timeoutId);
        activeTimers.delete(guildId);
        await interaction.reply('The VC monitor has been successfully canceled.');
    }
});

client.login(process.env.TOKEN);
