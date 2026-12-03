// PLAYER AUTHENTICATION
async function checkLogin() {
    try {
        const response = await fetch("/api/auth/me");
        const data = await response.json();

        if (!data.success) {
            window.location.href = "/login.html";
            return;
        }

        document.getElementById("username").textContent =
            data.user?.username || "Player";

    } catch (error) {
        console.error("Login check error:", error);
        window.location.href = "/login.html";
    }
}

// LOGOUT
document.getElementById("logout-btn").addEventListener("click", async () => {
    try {
        await fetch("/api/auth/logout", {
            method: "POST"
        });

        window.location.href = "/login.html";

    } catch (error) {
        console.error("Logout error:", error);
    }
});


// GAME DATA

const levels = ["Easy", "Medium", "Hard"];
const categories = ["Fruits", "Vegetables", "Animals"];

let currentCategory = "";

// GAME VARIABLES
let score = 0;
let lives = 3;
let timeLeft = 30;

let currentLevel = 0;
let currentStage = 0;

let currentQuestion = null;

let selectedLetters = [];
let selectedButtons = [];
let missingSlots = [];

let activeSlotIndex = 0;

let timer = null;
let gameRunning = false;
let hintUsed = false;

let completedQuestions = 0;

// HTML ELEMENTS

const scoreElement = document.getElementById("score");
const livesElement = document.getElementById("lives");
const timerElement = document.getElementById("timer");

const levelElement = document.getElementById("level");
const stageElement = document.getElementById("stage");
const messageElement = document.getElementById("message");

const puzzleElement = document.getElementById("puzzle");
const selectedElement = document.getElementById("selected-letters");
const optionsElement = document.getElementById("letter-options");

const startButton = document.getElementById("start-btn");
const submitButton = document.getElementById("submit-btn");
const hintButton = document.getElementById("hint-btn");
const homeButton = document.getElementById("home-btn");

const resultSection = document.getElementById("result-section");


// UPDATE DISPLAY
function updateDisplay() {
    scoreElement.textContent = score;
    livesElement.textContent = lives;
    timerElement.textContent = timeLeft;

    levelElement.textContent = levels[currentLevel] + " Level";
    stageElement.textContent = `Stage ${currentStage + 1} of 3`;
}


// START GAME
async function startGame(resume = false) {
    try {
        if (!resume) {
            const selectedLevel =
                sessionStorage.getItem("selectedLevel") || "Easy";

            currentCategory =
                sessionStorage.getItem("selectedCategory");

            if (!categories.includes(currentCategory)) {
                throw new Error("Please select a category first.");
            }

            currentLevel = levels.indexOf(selectedLevel);

            if (currentLevel === -1) {
                currentLevel = 0;
            }

            const response = await fetch("/api/game/start", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    level: levels[currentLevel],
                    category: currentCategory
                })
            });

            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(
                    data.message || "Could not start game."
                );
            }

            currentQuestion = data.question;

            score = 0;
            completedQuestions = 0;
            currentStage = 0;

            // Keep lives when moving to the next level
            if (selectedLevel === "Easy") {
                lives = 3;
            } else {
                lives = Number(
                    sessionStorage.getItem("levelTransitionLives") || 3
                );
            }

            sessionStorage.removeItem("levelTransitionLives");

            // Save question for retry
            sessionStorage.setItem(
                "retryQuestion",
                JSON.stringify(currentQuestion)
            );

        } else {
            // Restore game after clicking Try Again

            score = Number(
                sessionStorage.getItem("retryScore") || 0
            );

            lives = Number(
                sessionStorage.getItem("retryLives") || 3
            );

            currentLevel = Number(
                sessionStorage.getItem("retryLevel") || 0
            );

            currentStage = Number(
                sessionStorage.getItem("retryStage") || 0
            );

            completedQuestions = Number(
                sessionStorage.getItem("retryCompletedQuestions") || 0
            );

            currentCategory =
                sessionStorage.getItem("selectedCategory");

            currentQuestion = JSON.parse(
                sessionStorage.getItem("retryQuestion") || "null"
            );

            if (!currentQuestion) {
                throw new Error("Could not restore the game question.");
            }

            sessionStorage.setItem(
                "selectedLevel",
                levels[currentLevel]
            );
        }

        document.getElementById("start-screen").style.display = "none";
        document.getElementById("game-screen").style.display = "block";

        timeLeft = 30;

        startStage();

    } catch (error) {
        console.error("Game start error:", error);

        alert(error.message || "Unable to start the game.");
    }
}


// START STAGE
function startStage() {
    clearInterval(timer);

    timeLeft = 30;
    hintUsed = false;

    selectedLetters = [];
    selectedButtons = [];

    gameRunning = true;

    resultSection.hidden = true;

    updateDisplay();
    displayQuestion();
    startTimer();

    messageElement.textContent = "Find the missing letters!";
}

// DISPLAY QUESTION
function displayQuestion() {
    const maskedWord = currentQuestion.maskedWord;

    currentQuestion.missing = [];
    missingSlots = [];

    puzzleElement.innerHTML = "";

    for (let i = 0; i < maskedWord.length; i++) {
        const letter = document.createElement("span");

        if (maskedWord[i] === "_") {
            currentQuestion.missing.push(i);

            letter.textContent = "_";
            letter.classList.add("missing-letter");

            letter.dataset.missingIndex = missingSlots.length;

            // Select or replace a missing letter
            letter.addEventListener("click", () => {
                chooseMissingSlot(
                    Number(letter.dataset.missingIndex)
                );
            });

            missingSlots.push(letter);

        } else {
            letter.textContent = maskedWord[i];
        }

        puzzleElement.appendChild(letter);
    }

    // Prepare empty slots
    selectedLetters = Array(missingSlots.length).fill(null);
    selectedButtons = Array(missingSlots.length).fill(null);

    // Automatically select the first blank
    activeSlotIndex = missingSlots.length > 0 ? 0 : null;

    updateSlotDisplay();

    selectedElement.textContent =
        "Select a letter for the highlighted blank";

    optionsElement.innerHTML = "";

    currentQuestion.options.forEach(letter => {
        const button = document.createElement("button");

        button.textContent = letter;
        button.className = "letter-option";

        button.addEventListener("click", () => {
            selectLetter(letter, button);
        });

        optionsElement.appendChild(button);
    });

    submitButton.disabled = true;
    hintButton.disabled = false;
}


// SELECT MISSING SLOT
function chooseMissingSlot(index) {
    if (
        !gameRunning ||
        index < 0 ||
        index >= missingSlots.length
    ) {
        return;
    }

    activeSlotIndex = index;

    updateSlotDisplay();

    selectedElement.textContent =
        "Selected slot " + (index + 1) + ". Choose a letter.";
}


// SELECT OR REPLACE LETTER
function selectLetter(letter, button) {
    if (!gameRunning || activeSlotIndex === null) {
        return;
    }

    const slotIndex = activeSlotIndex;

    // Prevent using the same button in another slot
    const alreadyUsed = selectedButtons.some(
        (selectedButton, index) =>
            selectedButton === button && index !== slotIndex
    );

    if (alreadyUsed) {
        return;
    }

    // Release the previous button in this slot
    const previousButton = selectedButtons[slotIndex];

    if (previousButton) {
        previousButton.disabled = false;
        previousButton.classList.remove("selected");
    }

    // Replace the selected letter
    selectedLetters[slotIndex] = letter;
    selectedButtons[slotIndex] = button;

    button.disabled = true;
    button.classList.add("selected");

    updateSlotDisplay();

    selectedElement.textContent =
        "Selected: " +
        selectedLetters
            .map(item => item || "_")
            .join(" ");

    updateSubmitButton();
}

// UPDATE SLOT DISPLAY
function updateSlotDisplay() {
    missingSlots.forEach((slot, index) => {
        if (selectedLetters[index]) {
            slot.textContent = selectedLetters[index];
            slot.classList.add("filled");
        } else {
            slot.textContent = "_";
            slot.classList.remove("filled");
        }

        slot.classList.toggle(
            "active-slot",
            index === activeSlotIndex
        );
    });
}


// UPDATE SUBMIT BUTTON
function updateSubmitButton() {
    const allSlotsFilled =
        selectedLetters.length === missingSlots.length &&
        selectedLetters.every(
            letter => letter !== null && letter !== ""
        );

    submitButton.disabled = !allSlotsFilled;
}


// REMOVE SELECTED LETTER
function removeLetterFrom(index) {
    if (
        !gameRunning ||
        index < 0 ||
        index >= selectedLetters.length
    ) {
        return;
    }

    const previousButton = selectedButtons[index];

    if (previousButton) {
        previousButton.disabled = false;
        previousButton.classList.remove("selected");
    }

    selectedLetters[index] = null;
    selectedButtons[index] = null;

    activeSlotIndex = index;

    updateSlotDisplay();

    selectedElement.textContent =
        "Selected: " +
        selectedLetters
            .map(item => item || "_")
            .join(" ");

    updateSubmitButton();
}

// CHECK ANSWER
async function checkAnswer() {
    if (!gameRunning) {
        return;
    }

    const answer = selectedLetters.join("");

    try {
        const response = await fetch("/api/game/answer", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                level: levels[currentLevel],
                stage: currentStage + 1,
                answer: answer
            })
        });

        const data = await response.json();

        if (!response.ok || !data.success) {
            messageElement.textContent =
                data.message || "Could not check your answer.";

            return;
        }

        if (data.correct) {
            clearInterval(timer);
            gameRunning = false;

            if (!data.alreadyScored) {
                score += data.pointsEarned;
            }

            completedQuestions++;

            updateDisplay();

            messageElement.textContent =
                data.alreadyScored
                    ? "Correct Answer!"
                    : "🎉 Correct Answer! +10 Points";

            setTimeout(() => {
                nextStage(data.question);
            }, 1200);

        } else {
            loseLife("❌ Wrong answer!");
        }

    } catch (error) {
        console.error("Answer checking error:", error);

        messageElement.textContent =
            "Server error. Please try again.";
    }
}

// SAVE RETRY STATE
function saveRetryState() {
    sessionStorage.setItem("retryScore", score);
    sessionStorage.setItem("retryLives", lives);
    sessionStorage.setItem("retryLevel", currentLevel);
    sessionStorage.setItem("retryStage", currentStage);

    sessionStorage.setItem(
        "retryCompletedQuestions",
        completedQuestions
    );

    sessionStorage.setItem(
        "selectedLevel",
        levels[currentLevel]
    );

    sessionStorage.setItem(
        "retryQuestion",
        JSON.stringify(currentQuestion)
    );

    sessionStorage.setItem(
        "selectedCategory",
        currentCategory
    );
}

// TIMER
function startTimer() {
    clearInterval(timer);

    timer = setInterval(() => {
        if (!gameRunning) {
            clearInterval(timer);
            return;
        }

        timeLeft--;

        if (timeLeft <= 0) {
            loseLife("time");
            return;
        }

        updateDisplay();

    }, 1000);
}

// LOSE LIFE
function loseLife(reason) {
    if (!gameRunning) {
        return;
    }

    clearInterval(timer);
    gameRunning = false;

    lives = Math.max(0, lives - 1);

    updateDisplay();

    saveRetryState();

    sessionStorage.setItem("lossReason", reason);

    if (lives <= 0) {
        window.location.href = "/game-over.html";
    } else {
        window.location.href = "/lost.html";
    }
}

// NEXT STAGE
function nextStage(nextQuestion) {
    clearInterval(timer);
    gameRunning = false;

    if (currentStage < 2) {
        currentStage++;

        currentQuestion = nextQuestion;

        sessionStorage.setItem(
            "retryQuestion",
            JSON.stringify(currentQuestion)
        );

        startStage();

    } else {
        const completedLevel = levels[currentLevel];
        const nextLevelIndex = currentLevel + 1;

        sessionStorage.setItem(
            "levelTransitionLives",
            lives
        );

        sessionStorage.setItem(
            "completedLevel",
            completedLevel
        );

        if (nextLevelIndex < levels.length) {
            sessionStorage.setItem(
                "nextLevel",
                levels[nextLevelIndex]
            );
        } else {
            sessionStorage.setItem("nextLevel", "Finished");
        }

        sessionStorage.setItem(
            "completedLevelScore",
            score
        );

        window.location.href = "/level-complete.html";
    }
}

// SHOW RESULT
function showResult(title, message, type) {
    resultSection.hidden = false;

    document.getElementById("result-title").textContent = title;
    document.getElementById("result-message").textContent = message;

    document.getElementById("retry-btn").hidden =
        type !== "retry";

    document.getElementById("next-btn").hidden =
        type !== "next";

    document.getElementById("dashboard-btn").hidden =
        type !== "complete";

    document.getElementById("leaderboard-btn").hidden =
        type !== "complete";

    submitButton.disabled = true;
    hintButton.disabled = true;
}

// RETRY STAGE
document.getElementById("retry-btn").addEventListener("click", () => {
    startStage();
});


// BACK TO DASHBOARD
document.getElementById("dashboard-btn").addEventListener("click", () => {
    window.location.href = "/dashboard.html";
});

// BANANA API HINT
async function getHint() {
    if (!gameRunning || hintUsed) {
        return;
    }

    hintButton.disabled = true;

    try {
        const response = await fetch("/api/hint/puzzle");
        const data = await response.json();

        if (!response.ok || !data.success) {
            throw new Error(
                data.message || "Could not load hint puzzle."
            );
        }

        // Pause the main game timer
        clearInterval(timer);

        puzzleElement.innerHTML = "";

        const image = document.createElement("img");

        image.src = data.question;
        image.alt = "Banana API Puzzle";
        image.style.maxWidth = "100%";
        image.style.maxHeight = "250px";

        puzzleElement.appendChild(image);

        selectedElement.innerHTML = "";

        const answerInput = document.createElement("input");

        answerInput.type = "number";
        answerInput.id = "hint-answer";
        answerInput.placeholder = "Enter your answer";

        const answerButton = document.createElement("button");

        answerButton.type = "button";
        answerButton.textContent = "Check Answer";

        const feedback = document.createElement("p");

        feedback.id = "hint-feedback";
        feedback.style.marginTop = "12px";
        feedback.style.fontWeight = "900";
        feedback.style.textAlign = "center";

        selectedElement.appendChild(answerInput);
        selectedElement.appendChild(answerButton);
        selectedElement.appendChild(feedback);

        answerButton.addEventListener("click", async () => {
            if (answerInput.value.trim() === "") {
                feedback.textContent = "Please enter your answer.";
                return;
            }

            answerButton.disabled = true;
            feedback.textContent = "Checking your answer...";

            try {
                const answerResponse = await fetch("/api/hint/answer", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        answer: answerInput.value
                    })
                });

                const answerData = await answerResponse.json();

                if (answerData.correct === true) {
                    hintUsed = true;

                    feedback.textContent = "🎉 Hint Unlocked!";

                    const hintLetters =
                        answerData.missingLetters.join(", ");

                    // Restore the original game question
                    displayQuestion();

                    selectedElement.innerHTML =
                        "<p>💡 Hint: " + hintLetters + "</p>";

                    hintButton.disabled = true;

                    // Resume the main game timer
                    startTimer();

                } else {
                    feedback.textContent =
                        answerData.message ||
                        "❌ Incorrect answer. Try again!";

                    answerInput.value = "";
                    answerButton.disabled = false;
                    answerInput.focus();
                }

            } catch (error) {
                console.error("Hint answer error:", error);

                feedback.textContent =
                    error.message || "Unable to check answer.";

                answerButton.disabled = false;
            }
        });

        answerInput.focus();

    } catch (error) {
        console.error("Hint loading error:", error);

        messageElement.textContent =
            error.message || "Could not load hint puzzle.";

        hintButton.disabled = false;

        if (gameRunning) {
            startTimer();
        }
    }
}

// BUTTON EVENTS
startButton.addEventListener("click", () => {
    startGame(false);
});

submitButton.addEventListener("click", checkAnswer);

hintButton.addEventListener("click", getHint);

document.getElementById("leaderboard-btn").addEventListener("click", () => {
    window.location.href = "/leaderboard.html";
});

// GO HOME BUTTON
if (homeButton) {
    homeButton.addEventListener("click", () => {
        // Save the current game before leaving
        saveRetryState();

        sessionStorage.setItem("autoResumeGame", "true");

        window.location.href = "/home-confirm.html";
    });
}


// INITIALIZE GAME
updateDisplay();

submitButton.disabled = true;
hintButton.disabled = true;

checkLogin();

// RESUME OR AUTO START GAME
if (sessionStorage.getItem("autoResumeGame") === "true") {
    sessionStorage.removeItem("autoResumeGame");

    startGame(true);

} else if (sessionStorage.getItem("autoStartGame") === "true") {
    sessionStorage.removeItem("autoStartGame");

    startGame(false);
}
