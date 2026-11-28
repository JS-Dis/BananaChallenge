
const express = require("express");
const bcrypt = require("bcryptjs");

const User = require("../models/user");
const authLimiter = require("../middleware/authLimiter");

const router = express.Router();

// Register
router.post("/register", authLimiter, async (req, res) => {
    try {
        const username =
            typeof req.body.username === "string"
                ? req.body.username.trim().toLowerCase()
                : "";

        const password = req.body.password;

        if (!/^[a-z0-9_]{3,20}$/.test(username)) {
            return res.status(400).json({
                success: false,
                message: "Username must be 3-20 characters and contain only letters, numbers or underscores."
            });
        }

        if (
            typeof password !== "string" ||
            password.length < 8 ||
            password.length > 72
        ) {
            return res.status(400).json({
                success: false,
                message: "Password must be between 8 and 72 characters."
            });
        }

        const existingUser = await User.findOne({ username });

        if (existingUser) {
            return res.status(409).json({
                success: false,
                message: "This username is already taken."
            });
        }

        const passwordHash = await bcrypt.hash(password, 12);

        const user = await User.create({
            username,
            passwordHash
        });

        return res.status(201).json({
            success: true,
            message: "Registration successful!",
            user: {
                id: user._id,
                username: user.username,
                score: user.score
            }
        });

    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "This username is already taken."
            });
        }

        console.error("Registration error:", error);

        return res.status(500).json({
            success: false,
            message: "Could not create your account."
        });
    }
});

// Login
router.post("/login", authLimiter, async (req, res) => {
    try {
        const username =
            typeof req.body.username === "string"
                ? req.body.username.trim().toLowerCase()
                : "";

        const password = req.body.password;

        if (!username || typeof password !== "string") {
            return res.status(400).json({
                success: false,
                message: "Enter your username and password."
            });
        }

        const user = await User.findOne({ username });

        if (
            !user ||
            !(await bcrypt.compare(password, user.passwordHash))
        ) {
            return res.status(401).json({
                success: false,
                message: "Invalid username or password."
            });
        }

        req.session.regenerate((error) => {
            if (error) {
                console.error("Session regeneration error:", error);

                return res.status(500).json({
                    success: false,
                    message: "Could not start your session."
                });
            }

            req.session.userId = user._id.toString();

            req.session.save((saveError) => {
                if (saveError) {
                    console.error("Login session save error:", saveError);

                    return res.status(500).json({
                        success: false,
                        message: "Could not save your login session."
                    });
                }

                return res.json({
                    success: true,
                    message: "Login successful!",
                    user: {
                        id: user._id,
                        username: user.username,
                        score: user.score
                    }
                });
            });
        });

    } catch (error) {
        console.error("Login error:", error);

        return res.status(500).json({
            success: false,
            message: "Could not log in. Please try again."
        });
    }
});

// Check login status
router.get("/me", async (req, res) => {
    try {
        if (!req.session.userId) {
            return res.status(401).json({
                success: false,
                message: "Not logged in."
            });
        }

        const user = await User.findById(req.session.userId)
            .select("username score");

        if (!user) {
            return req.session.destroy(() => {
                res.status(401).json({
                    success: false,
                    message: "Please log in again."
                });
            });
        }

        res.json({
            success: true,
            user: {
                id: user._id,
                username: user.username,
                score: user.score
            }
        });

    } catch (error) {
        console.error("Session check error:", error.message);

        res.status(500).json({
            success: false,
            message: "Could not check login status."
        });
    }
});

// Logout
router.post("/logout", (req, res) => {
    req.session.destroy((error) => {
        if (error) {
            return res.status(500).json({
                success: false,
                message: "Could not log out."
            });
        }

        res.clearCookie("banana.sid");

        res.json({
            success: true,
            message: "Logged out successfully."
        });
    });
});

module.exports = router;
