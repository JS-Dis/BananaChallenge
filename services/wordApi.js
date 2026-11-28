
const WORD_API_URL = "https://api.datamuse.com/words";

// Category-specific word banks
const categoryWords = {
    Fruits: [
        "APPLE", "MANGO", "BANANA", "ORANGE", "GRAPE",
        "PAPAYA", "GUAVA", "LEMON", "PEACH", "CHERRY",
        "MELON", "PLUM", "PEAR", "KIWI", "AVOCADO"
    ],

    Vegetables: [
        "CARROT", "POTATO", "CABBAGE", "ONION", "TOMATO",
        "CUCUMBER", "PUMPKIN", "SPINACH", "BEETROOT",
        "RADISH", "CELERY", "GARLIC", "PEPPER", "BROCCOLI"
    ],

    Animals: [
        "TIGER", "RABBIT", "ELEPHANT", "MONKEY", "LION",
        "ZEBRA", "GIRAFFE", "HORSE", "DOG", "CAT",
        "DOLPHIN", "PANDA", "SNAKE", "EAGLE", "TURTLE"
    ]
};

// Get category words
async function getCategoryWords(category) {

    const selectedCategory =
        category.charAt(0).toUpperCase() +
        category.slice(1).toLowerCase();

    const allowedWords = categoryWords[selectedCategory];

    if (!allowedWords) {
        throw new Error("Invalid category: " + category);
    }

    const topic = {
        Fruits: "fruit",
        Vegetables: "vegetable",
        Animals: "animal"
    };

    try {

        const response = await fetch(
            `${WORD_API_URL}?topics=${encodeURIComponent(topic[selectedCategory])}&max=1000`
        );

        if (!response.ok) {
            throw new Error("Word API request failed");
        }

        const data = await response.json();

        const apiWords = data
            .map(item => item.word.toUpperCase())
            .filter(word =>
                allowedWords.includes(word) &&
                /^[A-Z]+$/.test(word) &&
                word.length >= 4 &&
                word.length <= 10
            );

        return [...new Set([...apiWords, ...allowedWords])];

    } catch (error) {

        console.error("Word API Error:", error.message);

        // Backup word list
        return allowedWords;
    }
}

module.exports = { getCategoryWords };
