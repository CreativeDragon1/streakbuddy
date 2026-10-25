require("dotenv").config();

const { App } = require("@slack/bolt");
const express = require("express");
const server = express();
const crypto = require("crypto");
const cookieParser = require("cookie-parser");

server.use(express.json());
server.use(cookieParser());

const app = new App({
    token: process.env.SLACK_BOT_TOKEN,
    appToken: process.env.SLACK_APP_TOKEN,
    socketMode: true
});

// ------------------------------- VARIABLES START -------------------------------

const goals = [];
const auth_token = [];
const remind = [];
const timezones = [];
const times = [];
const done = [];


// ------------------------------- VARIABLES END -------------------------------
// ------------------------------- HACKATIME START -------------------------------

server.get("/login", (req, res) => {
    const state = crypto.randomBytes(32).toString("hex");
    const params = new URLSearchParams({
        client_id: process.env.UID,
        redirect_uri: process.env.URI,
        response_type: "code",
        scope: "profile read",
        state: state
    });

    //putting ts into a cookie
    res.cookie("oauth_state", state);

    res.redirect(`https://hackatime.hackclub.com/oauth/authorize?${params}`);
});



server.get("/finish", (req, res) => {
    const ture_state = req.cookies.oauth_state;
    const hackatime_state = req.query.state;

    // CHECKING IF STATE IS SAME SAME

    if (hackatime_state != ture_state) {
        return res.status(400).send("Invalid OAuth State")
    }

    // Getting authorisation code

    // Setting params

    const params = new URLSearchParams({
        client_id: process.env.UID,
        client_secret: process.env.SECRET,
        code: req.query.code,
        redirect_uri: process.env.URI,
        grant_type: "authorization_code"
    });

    // Getting the access token and storing it in token

    fetch(`https://hackatime.hackclub.com/oauth/token?${params}`, {
        method: "POST"
    })
        .then(response => response.json())
        .then(json => {
            console.log(json);
            // res.send("OAuth Sucessful");
            const token = json.access_token;
            console.log(token);

            fetch(`https://hackatime.hackclub.com/api/v1/authenticated/me`, {
                method: "GET",
                headers: {
                    Authorization: `Bearer ${token}`
                }
            })
                .then(response => response.json())
                .then(json => {
                    //fetching token
                    console.log(json);
                    const Slack_ID = json.slack_id;
                    console.log(Slack_ID);

                    // Storing the token

                    auth_token[Slack_ID] = token;
                })
        });

    res.redirect("https://creativedragon1.github.io/streakbuddy/finish");
});


// ------------------------------- HACKATIME END -------------------------------
// ------------------------------- BOT START -------------------------------

// ALL THE COMMANDS STUFF HERE

// HELP UPDATE AT THE END REMEMBER TO DO SO

app.command("/streaksaver-help", async ({ command, ack, respond }) => {
    await ack();
    await respond({
        text: `
Commands available:
/streaksaver-ping - tests the latence of the bot
/streaksaver-help - you just found out what it does
/streaksaver-set_goal - sets your goal for the day
/streaksaver-get_goal - tells you what your goal was
/streaksaver-connect - connects hackatime account
/streaksaver-hours - Tells you your logged hours for today
/streaksaver-remind - reminds you stuff
/streaksaver-un-remind  - stops reminding you stuff
/streaksaver-reminder-time - Sets your reminder time
        `})
    // Update the above string whenever you add a new command IMPORTANT
});

// CHECK HOURS

app.command("/streaksaver-hours", async ({ command, ack, respond }) => {
    await ack();

    // AII ALERT
    // I tried my best to go on stack over flow find solutions but my problem was so niche, since we live in different timezones and im guessing hackatime servers 
    //live in the us, the timezones dont match, i have no idea what im doing wrong, so i had to resort to using AI EVEN IF I DIDNT WANT TO
    const date = new Date();
    date.setDate(date.getDate());

    const formatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/New_York',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    });

    const yesterdaysDate = formatter.format(date);
    console.log(yesterdaysDate);

    // AI END
    const response = await fetch(`https://hackatime.hackclub.com/api/v1/authenticated/hours?start_date=${yesterdaysDate}`, {
        method: "GET",
        headers: {
            start_date: yesterdaysDate, //YOU HAD TO PUT THE THING IN URL NOT HEADERS I am gen so dumb 
            Authorization: `Bearer ${auth_token[command.user_id]}`
        }
    });

    const json = await response.json();
    console.log(json);

    const time = (json.total_seconds) / 3600;

    await respond({ text: `Logged hours for this week: ${time}` });

});

//PINGS BABY

app.command("/streaksaver-ping", async ({ command, ack, respond }) => {
    const start = Date.now();
    await ack();
    const latency = Date.now() - start;
    await respond({ text: `Pong!\nLatency: ${latency}ms` });
});

// SET DA GOALS

app.command("/streaksaver-set_goal", async ({ ack, command, respond }) => {
    await ack();
    const goal = command.text.trim();

    if (goal === "") {
        await respond({ text: "Please provide a goal for the day." });
        return;
    }
    goals[command.user_id] = goal

    await respond({ text: `Your goal for the day has been set to: "${goal}"` });
});


// GET DA GOALS

app.command("/streaksaver-get_goal", async ({ ack, command, respond }) => {
    const goal = goals[command.user_id]

    await ack();
    if (goal === "") {
        await respond({ text: "Please set a goal first using /doyowork-set_goal" })
    } else {
        await respond({ text: `Your goal for the day is: "${goal}"` })
    }
});


// BOT CONNECTING TO HACKATIME IMPORTANT 

//  DONE YET HAVE TO IMPLEMENT

app.command("/streaksaver-connect", async ({ ack, command, respond }) => {
    await ack();

    await respond({
        text: "Click on the button below. You will be redirected to hackatime OAuth",
        blocks: [
            {
                type: "section",
                text: {
                    type: "mrkdwn",
                    text: "Click button below to connect to hackactime"
                }
            },
            {
                type: "actions",
                elements: [
                    {
                        type: "button",
                        text: {
                            type: "plain_text",
                            text: "Connect"
                        },
                        url: "https://creativedragon1.github.io/streakbuddy/login",
                        action_id: "open_website"
                    }
                ]
            }
        ]
        // action_id: "connect"
    });
});



app.command("/streaksaver-remind", async ({ ack, command, respond }) => {
    await ack();
    remind[command.user_id] = true;

    const userInfo = await app.client.users.info({
        user: command.user_id
    });

    timezones[command.user_id] = userInfo.user.tz;

    console.log("done");
    done[command.user_id] = false;
    await respond({ text: "Reminder set, run /streaksaver-reminder-time to set the time you want to be reminded at" })
    // await app.client.chat.postMessage({
    //     channel: command.user_id,
    //     text: "GO WORK ON YOUR PROJECT!"
    // })
});

app.command("/streaksaver-un-remind", async ({ ack, respond, command }) => {
    await ack();
    remind[command.user_id] = false;
    console.log("removed");
});

app.command("/streaksaver-reminder-time", async ({ ack, respond, command }) => {
    await ack();
    if (/^\d{2}:\d{2}/.test(command.text)) {
        times[command.user_id] = command.text;
        console.log(command.text);
        await respond({ text: "Reminder set " });
    } else {
        await respond({ text: "Please give an input in the form of HH:MM in 24 hour format" });
    }
})


// COMMAND END
// BACKGROUND LOOP

//LOGIC so this thing is gonna check every minute and thru all the users if like the dude has a reminder set at that time
//Problem 1 I need to store everyones like timezone data somewhere, this can probably be done by just creating a slash command that you run that will start reminders for you
//implementation 

setInterval(async () => {

    // AII ALERT
    // I tried my best to go on stack over flow find solutions but my problem was so niche, since we live in different timezones and im guessing hackatime servers 
    //live in the us, the timezones dont match, i have no idea what im doing wrong, so i had to resort to using AI EVEN IF I DIDNT WANT TO
    const date = new Date();
    date.setDate(date.getDate());

    const formatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/New_York',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    });

    const yesterdaysDate = formatter.format(date);
    console.log(yesterdaysDate);

    // AI END

    for (const userId in remind) {

        const response = await fetch(`https://hackatime.hackclub.com/api/v1/authenticated/hours?start_date=${yesterdaysDate}`, {
            method: "GET",
            headers: {
                start_date: yesterdaysDate, //YOU HAD TO PUT THE THING IN URL NOT HEADERS I am gen so dumb 
                Authorization: `Bearer ${auth_token[userId]}`
            }
        });

        const json = await response.json();
        console.log(json);

        const time = (json.total_seconds) / 60;
        console.log(time)
        if (time > 30) {
            done[userId] = true;
        } else {
            done[userId] = false;
        }
    }
}, 1000);

setInterval(async () => {
    const now = new Date();
    for (const userId in remind) {
        console.log(userId, remind[userId]);
        console.log(done[userId], remind[userId]);
        console.log(timezones[userId], times[userId]);

        //AI generated below bit, cuz i dont understand it asw
        const localTime = new Intl.DateTimeFormat("en-GB", {
            timeZone: timezones[userId],
            hour: "2-digit",
            minute: "2-digit",
            hour12: false
        }).format(now);
        //AI slop ends here

        console.log(localTime);

        console.log(remind[userId] === true && done[userId] !== true)
        if (remind[userId] === true && done[userId] !== true) {

            const dm = await app.client.conversations.open({
                users: userId,
            });

            console.log(localTime);


            if (localTime.toString() === times[userId].toString()) {
                console.log("bro chacho is not good to go");

                try {
                    done[userId] = false;
                    await app.client.chat.postMessage({
                        channel: dm.channel.id,
                        text: "GO WORK ON YOUR PROJECT!"
                    });
                } catch (error) {
                    done[userId] = true;
                    console.error("Failed to send reminder:", error);

                }

            } else if (localTime === "18:00") {
                console.log("bro chacho not is  good to go")
                try {
                    await app.client.chat.postMessage({
                        channel: dm.channel.id,
                        text: "GO WORK ON YOUR PROJECT!"
                    });
                } catch (error) {
                    console.error("Failed to send reminder:", error);

                }
            };
        };
    };
}, 60 * 1000);


// ------------------------------- BOT END -------------------------------
// ------------------------------- API SHYT -------------------------------


server.get("/api/goals/:userId", (req, res) => {
    const userId = req.params.userId;
    const goal = goals[userId];

    if (!goal) {
        return res.status(404).json({
            error: "No goal found"
        })
    }

    res.json({
        userId: userId,
        goal: goal
    })
});

server.get("/api/streak/:userId", (req, res) => {
    const userId = req.params.userId
    var streak = 0

    fetch("https://hackatime.hackclub.com/api/v1/authenticated/streak", {
        method: "GET",
        headers: {
            Authorization: `Bearer ${auth_token[userId]}`
        }
    })
        .then(response => response.json())
        .then(json => {
            streak = json.streak_days;
            console.log(streak)
            res.json({
                userId: userId,
                streak: streak
            })
        })
        .catch(error => {
            console.error(error);

            res.status(500).json({
                error: "An error occured"
            })
        });

});

server.get("/api/hours/:userId", (req, res) => {
    const userId = req.params.userId
    var hora = 0

    // AII ALERT
    // I tried my best to go on stack over flow find solutions but my problem was so niche, since we live in different timezones and im guessing hackatime servers 
    //live in the us, the timezones dont match, i have no idea what im doing wrong, so i had to resort to using AI EVEN IF I DIDNT WANT TO
    const date = new Date();
    date.setDate(date.getDate());

    const formatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/New_York',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    });

    const yesterdaysDate = formatter.format(date);
    console.log(yesterdaysDate);

    // AI END
    const response = fetch(`https://hackatime.hackclub.com/api/v1/authenticated/hours?start_date=${yesterdaysDate}`, {
        method: "GET",
        headers: {
            start_date: yesterdaysDate, //YOU HAD TO PUT THE THING IN URL NOT HEADERS I am gen so dumb 
            Authorization: `Bearer ${auth_token[userId]}`
        }
    }).then(response => response.json())
        .then(json => {
            hora = (json.total_seconds) / 3600;

            res.json({
                userId: userId,
                hours: hora
            });
        }).catch(error => {
            console.error(error);

            res.status(500).json({
                error: "Something went wrong"
            });
        });
});

// ------------------------------- API END -------------------------------
// ------------------------------- STARTING CONFIRMATION -------------------------------

server.listen(3000, () => {
    console.log("Server is running")
});


(async () => {
    await app.start();
    console.log("bot is running!");
})();


