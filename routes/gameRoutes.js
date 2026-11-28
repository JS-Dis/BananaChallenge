
const express = require("express");
const router = express.Router();

const User = require("../models/user");
const requireLogin = require("../middleware/authMiddleware");
const { getCategoryWords } = require("../services/wordApi");

// ======================================
// GAME SETTINGS
// ======================================

const allowedLevels = ["Easy", "Medium", "Hard"];

const allowedCategories = [
    "Fruits",
    "Vegetables",
    "Animals"
];

const missingLetterCount = {
    Easy: 1,
    Medium: 2,
    Hard: 3
};

// ======================================
// HELPER - RANDOM ITEM
// ======================================

function randomItem(array) {
    return array[Math.floor(Math.random() * array.length)];
}

// ======================================
// HELPER - GENERATE RANDOM QUESTION
// ======================================

async function generateQuestion(category, level, usedWords = []) {

const words = await getCategoryWords(category);
    const availableWords = words.filter(word =>
        word.length >= missingLetterCount[level] + 1 &&
        !usedWords.includes(word)
    );

    if (availableWords.length === 0) {
        throw new Error("No suitable words available for this category.");
    }

    const word = randomItem(availableWords);

    const indexes = [];

    while (indexes.length < missingLetterCount[level]) {
        const index = Math.floor(Math.random() * word.length);

        if (!indexes.includes(index)) {
            indexes.push(index);
        }
    }

    indexes.sort((a, b) => a - b);

    const correctAnswer = indexes
        .map(index => word[index])
        .join("");

    const maskedWord = word
        .split("")
        .map((letter, index) =>
            indexes.includes(index) ? "_" : letter
        )
        .join("");

    // Create letter options
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

    const distractors = alphabet.filter(letter =>
        !correctAnswer.includes(letter)
    );

    const options = [
        ...correctAnswer.split(""),
        ...distractors.sort(() => Math.random() - 0.5)
            .slice(0, 6)
    ];

    // Shuffle options
    options.sort(() => Math.random() - 0.5);

    return {
        word,
        missing: indexes,
        correctAnswer,
        maskedWord,
        options
    };
}

// ======================================
// HELPER - PUBLIC QUESTION DATA
// ======================================

function getQuestionData(question) {
    return {
        maskedWord: question.maskedWord,
        missingCount: question.missing.length,
        options: question.options
    };
}

// ======================================
// GAME START API
// ======================================

router.post("/start", requireLogin, async (req, res) => {

    try {

        const { level, category } = req.body;

        if (
            !allowedLevels.includes(level) ||
            !allowedCategories.includes(category)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid level or category."
            });
        }

        const firstQuestion = await generateQuestion(
            category,
            level
        );

        req.session.activeGame = {
            level,
            category,
            nextStage: 1,
            scoredStages: [],
            completed: false,
            usedWords: [firstQuestion.word],
            currentQuestion: firstQuestion
        };

        // Clear previous hint answer
        req.session.hintSolution = null;

        req.session.save(error => {

            if (error) {
                console.error("Session save error:", error);

                return res.status(500).json({
                    success: false,
                    message: "Could not start the game."
                });
            }

            res.json({
                success: true,
                message: "New game started!",
                level,
                category,
                stage: 1,
                question: getQuestionData(firstQuestion)
            });

        });

    } catch (error) {

        console.error("Game start error:", error.message);

        res.status(500).json({
            success: false,
            message: "Could not start the game."
        });

    }

});

// ======================================
// GAME ANSWER API
// ======================================

router.post("/answer", requireLogin, async (req, res) => {

    try {

        const { level, stage, answer } = req.body;

        if (
            typeof level !== "string" ||
            !allowedLevels.includes(level) ||
            !Number.isInteger(stage) ||
            stage < 1 ||
            stage > 3 ||
            typeof answer !== "string" ||
            answer.length > 3
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid game answer request."
            });
        }

        const game = req.session.activeGame;

        if (!game || game.completed) {
            return res.status(403).json({
                success: false,
                message: "Please start a new game."
            });
        }

        if (
            level !== game.level ||
            stage !== game.nextStage
        ) {
            return res.status(403).json({
                success: false,
                message: "Invalid game progression."
            });
        }

        const question = game.currentQuestion;

        if (!question) {
            return res.status(400).json({
                success: false,
                message: "No active question found."
            });
        }

        const submittedAnswer = answer.trim().toUpperCase();

        if (submittedAnswer !== question.correctAnswer) {
            return res.json({
                success: true,
                correct: false,
                pointsEarned: 0
            });
        }

        const stageKey = `${level}-${stage}`;

        if (game.scoredStages.includes(stageKey)) {
            return res.status(409).json({
                success: false,
                message: "This stage has already been scored."
            });
        }

        // Generate the next question before awarding points
        let nextQuestion = null;

        if (stage < 3) {

            nextQuestion = await generateQuestion(
                game.category,
                game.level,
                game.usedWords
            );

        }

        const user = await User.findByIdAndUpdate(
            req.session.userId,
            { $inc: { score: 10 } },
            { new: true, runValidators: true }
        );

        if (!user) {
            return res.status(401).json({
                success: false,
                message: "User account not found."
            });
        }

        game.scoredStages.push(stageKey);

        if (stage < 3) {

            game.nextStage = stage + 1;
            game.currentQuestion = nextQuestion;
            game.usedWords.push(nextQuestion.word);

        } else {

            game.completed = true;
            game.currentQuestion = null;

        }

        req.session.activeGame = game;

        req.session.save(error => {

            if (error) {
                console.error("Game session save error:", error);

                return res.status(500).json({
                    success: false,
                    message: "Could not save game progress."
                });
            }

            res.json({
                success: true,
                correct: true,
                pointsEarned: 10,
                score: user.score,
                nextStage: game.nextStage,
                completed: game.completed,
                question: nextQuestion
                    ? getQuestionData(nextQuestion)
                    : null
            });

        });

    } catch (error) {

        console.error("Game answer error:", error.message);

        res.status(500).json({
            success: false,
            message: "Could not check the answer."
        });

    }

});

// ======================================
// LEADERBOARD API
// ======================================

router.get("/leaderboard", async (req, res) => {

    try {

        const users = await User.find({})
            .select("username score")
            .sort({ score: -1, username: 1 })
            .limit(10)
            .lean();

        res.json({
            success: true,
            leaderboard: users.map((user, index) => ({
                rank: index + 1,
                username: user.username,
                score: user.score
            }))
        });

    } catch (error) {

        console.error("Leaderboard error:", error.message);

        res.status(500).json({
            success: false,
            message: "Could not load the leaderboard."
        });

    }

});

// ======================================
// EXPORT ROUTER
// ======================================

module.exports = router;
