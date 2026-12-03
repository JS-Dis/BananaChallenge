
require("dotenv").config();

const express = require("express");
const mongoose = require("mongoose");
const session = require("express-session");
const MongoStore = require("connect-mongo").default;

// Import routes
const authRoutes = require("./routes/authRoutes");
const gameRoutes = require("./routes/gameRoutes");
const hintRoutes = require("./routes/hintRoutes");

// Import model and middleware
const User = require("./models/user");
const requireLogin = require("./middleware/authMiddleware");

const app = express();
const PORT = 3000;


// ======================================
// MIDDLEWARE
// ======================================

app.use(express.json({ limit: "10kb" }));

if (process.env.NODE_ENV === "production") {
    app.set("trust proxy", 1);
}

app.use(
    session({
        name: "banana.sid",
        secret: process.env.SESSION_SECRET,
        resave: false,
        saveUninitialized: false,
        store: MongoStore.create({
            mongoUrl: process.env.MONGODB_URI,
            collectionName: "sessions"
        }),
        cookie: {
            httpOnly: true,
            sameSite: "lax",
            secure: process.env.NODE_ENV === "production",
            maxAge: 1000 * 60 * 60 * 24
        }
    })
);


// ======================================
// AUTHENTICATION ROUTES
// ======================================

app.use("/api/auth", authRoutes);
app.use("/api/game", gameRoutes);
app.use("/api", gameRoutes);
app.use("/api/hint", hintRoutes);

// ======================================
// STATIC FILES
// ======================================

app.get("/", (req, res) => {
    res.redirect("/intro.html");
});

app.use(express.static(__dirname, { dotfiles: "deny" }));


// ======================================
// HEALTH CHECK
// ======================================

app.get("/api/health", (req, res) => {
    res.json({
        success: true,
        message: "Banana Challenge server is running!"
    });
});

// ======================================
// MISSING LETTERS GAME
// ======================================

// Server-side questions
const gameQuestions = {
    Easy: [
        { word: "CAT", missing: [1] },
        { word: "BOOK", missing: [2] },
        { word: "FISH", missing: [1] }
    ],

    Medium: [
        { word: "APPLE", missing: [1, 3] },
        { word: "ORANGE", missing: [2, 4] },
        { word: "BANANA", missing: [1, 4] }
    ],

    Hard: [
        { word: "ELEPHANT", missing: [1, 4, 6] },
        { word: "COMPUTER", missing: [2, 4, 6] },
        { word: "NOTEBOOK", missing: [1, 3, 6] }
    ]
};



// ======================================
// LEGACY ANSWER API
// ======================================

app.post("/api/answer", requireLogin, async (req, res) => {

    const { answer } = req.body;
    const solution = req.session.currentSolution;

    if (solution === undefined || solution === null) {
        return res.status(400).json({
            success: false,
            message: "Please load a puzzle first."
        });
    }

    if (
        answer === undefined ||
        answer === null ||
        String(answer).trim() === "" ||
        !Number.isFinite(Number(answer))
    ) {
        return res.status(400).json({
            success: false,
            message: "Please enter a valid number."
        });
    }

    const correct = Number(answer) === Number(solution);

    // Prevent repeated answers
    req.session.currentSolution = null;

    try {
        let pointsEarned = 0;
        let newScore = null;

        if (correct) {
            pointsEarned = 10;

            const user = await User.findByIdAndUpdate(
                req.session.userId,
                { $inc: { score: pointsEarned } },
                { new: true, runValidators: true }
            );

            if (!user) {
                return res.status(401).json({
                    success: false,
                    message: "User account not found. Please log in again."
                });
            }

            newScore = user.score;
        }

        res.json({
            success: true,
            correct,
            pointsEarned,
            score: newScore
        });

    } catch (error) {
        console.error("Answer/score error:", error.message);

        res.status(500).json({
            success: false,
            message: "Could not save your score. Please try again."
        });
    }
});


// ======================================
// MONGODB CONNECTION & SERVER START
// ======================================

async function startServer() {
    try {
        if (!process.env.MONGODB_URI || !process.env.SESSION_SECRET) {
            throw new Error(
                "MONGODB_URI and SESSION_SECRET must be set in .env"
            );
        }

        await mongoose.connect(process.env.MONGODB_URI);

        console.log("MongoDB connected successfully!");

        app.listen(PORT, () => {
            console.log(
                `PICOLA server running at http://localhost:${PORT}`
            );
        });

    } catch (error) {
        console.error("Server startup failed:", error.message);
        process.exit(1);
    }
}

startServer();
