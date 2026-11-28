
const express = require("express");
const router = express.Router();

const requireLogin = require("../middleware/authMiddleware");
const { fetchBananaPuzzle } = require("../services/bananaApi");


// ======================================
// LOAD BANANA API HINT PUZZLE
// ======================================

router.get("/puzzle", requireLogin, async (req, res) => {
    try {
        const puzzle = await fetchBananaPuzzle();

        // Store the correct answer in the player's session
        req.session.hintSolution = puzzle.solution;

        req.session.save((error) => {
            if (error) {
                console.error("Hint session save error:", error);

                return res.status(500).json({
                    success: false,
                    message: "Could not save the hint puzzle."
                });
            }

            res.json({
                success: true,
                question: puzzle.question
            });
        });

    } catch (error) {
        console.error("Hint Puzzle Error:", error.message);

        res.status(502).json({
            success: false,
            message: "Could not load the hint puzzle. Please try again later."
        });
    }
});


// ======================================
// CHECK BANANA API HINT ANSWER
// ======================================

router.post("/answer", requireLogin, (req, res) => {

    const solution = req.session.hintSolution;
    const { answer } = req.body;

    if (solution === undefined || solution === null) {
        return res.status(400).json({
            success: false,
            message: "Please load a hint puzzle first."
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

let missingLetters = [];

if (correct) {

    const question = req.session.activeGame?.currentQuestion;

    if (!question) {
        return res.status(400).json({
            success: false,
            message: "No active game question found."
        });
    }

    missingLetters = question.missing.map(
        index => question.word[index]
    );

    req.session.hintSolution = null;
}

    req.session.save((error) => {

        if (error) {
            console.error("Hint session save error:", error);

            return res.status(500).json({
                success: false,
                message: "Could not save your answer. Please try again."
            });
        }

        return res.json({
    success: true,
    correct: correct,
    missingLetters: correct ? missingLetters : [],
    message: correct
        ? "🎉 Hint Unlocked!"
        : "❌ Incorrect answer. Try again!"
});

    });
});


// Export router
module.exports = router;
