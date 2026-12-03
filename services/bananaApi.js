
const BANANA_API_URL =
    "https://marcconrad.com/uob/banana/api.php?out=json";

// Fetch a puzzle from the external Banana API
async function fetchBananaPuzzle() {
    try {
        const response = await fetch(BANANA_API_URL, {
            method: "GET",
            headers: {
                Accept: "application/json"
            },
            signal: AbortSignal.timeout(10000)
        });

        // Check HTTP response status
        if (!response.ok) {
            throw new Error(
                `Banana API returned HTTP ${response.status}`
            );
        }

        // Parse JSON response
        const data = await response.json();

        // Validate API response
        if (
            !data ||
            !data.question ||
            data.solution === undefined ||
            !Number.isFinite(Number(data.solution))
        ) {
            throw new Error("Invalid Banana API response.");
        }

        return {
            question: data.question,
            solution: Number(data.solution)
        };

    } catch (error) {
        console.error("Banana API Service Error:", error.message);

        throw new Error(
            "Unable to retrieve a puzzle from the Banana API."
        );
    }
}

module.exports = {
    fetchBananaPuzzle
};
