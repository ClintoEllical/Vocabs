document.addEventListener("DOMContentLoaded", () => {
    let data = {};
    let allKeys = [];
    let keys = [];
    let activeFile = "";
    let studyMode = "all";
    let index = 0;
    let correctCount = 0;
    let wrongCount = 0;
    let unansweredCount = 0;
    let currentAnswered = false;
    let sessionResults = new Map();
    let timer;
    let secondsElapsed = 0;
    let isTimerRunning = false;

    const wordElement = document.getElementById("display-area-left-key");
    const answerElement = document.getElementById("display-area-left-value");
    const progressElement = document.getElementById("word-progress");
    const nextButton = document.getElementById("next-button");
    const previousButton = document.getElementById("previous-button");
    const cardPanel = document.querySelector(".content");
    const nextWordPreview = document.getElementById("next-word-preview");
    const nextProgressPreview = document.getElementById("next-progress-preview");
    const fileList = document.getElementById("file-list");
    const fileStatus = document.getElementById("file-status");
    const markButton = document.getElementById("mark-button");
    const allWordsButton = document.getElementById("all-words-button");
    const markedWordsButton = document.getElementById("marked-words-button");
    const markedSummary = document.getElementById("marked-summary");
    const accountButton = document.getElementById("account-button");
    const logoutButton = document.getElementById("logout-button");
    const accountStatus = document.getElementById("account-status");
    const authDialog = document.getElementById("auth-dialog");
    const authForm = document.getElementById("auth-form");
    const authMessage = document.getElementById("auth-message");
    const scorePanel = document.getElementById("score-panel");
    const scoreToggle = document.getElementById("score-toggle");
    const MARKS_STORAGE_KEY = "germanLearnMarkedWords";
    const MIGRATED_USERS_KEY = "germanLearnMigratedUsers";
    const config = window.SUPABASE_CONFIG || {};
    const supabaseClient = config.url && config.anonKey && window.supabase
        ? window.supabase.createClient(config.url, config.anonKey)
        : null;
    let currentUser = null;
    const vocabularyFiles = [
        "A1 Chapter 01.js",
        "A1 Chapter 02.js",
        "A1 Chapter 03.js",
        "A1 Chapter 04.js",
        "A1 Chapter 05.js",
        "A1 Chapter 06.js",
        "A1 Chapter 07.js",
        "A1 Chapter 08.js",
        "A1 Chapter 09.js",
        "A1 Chapter 10.js",
        "A1 Chapter 11.js",
        "A2 Chapter 01.js",
        "A2 Chapter 02.js",
        "A2 Chapter 03.js",
        "A2 Chapter 04.js",
        "A2 Chapter 05.js",
        "A2 Chapter 06.js",
        "A2 Chapter 07.js",
        "A2 Chapter 08.js",
        "A2 Chapter 09.js",
        "A2 Chapter 10.js",
        "A2 Chapter 11.js",
        "B1 Chapter 01.js",
        "B1 Chapter 02.js",
        "B1 Chapter 03.js",
        "B1 Chapter 04.js",
        "B1 Chapter 05.js",
        "B1 Chapter 06.js",
        "B1 Chapter 07.js",
        "B1 Chapter 08.js",
        "Article 101.js",
        "Article 102.js",
        "Article 103.js",
        "Article 104.js"
    ];

    function readAllMarks() {
        try {
            return JSON.parse(localStorage.getItem(MARKS_STORAGE_KEY)) || {};
        } catch {
            return {};
        }
    }

    function getMarkedWords() {
        if (!activeFile) return [];
        const marks = readAllMarks()[activeFile];
        return Array.isArray(marks) ? marks : [];
    }

    function saveMarkedWords(words) {
        const allMarks = readAllMarks();
        allMarks[activeFile] = words;
        localStorage.setItem(MARKS_STORAGE_KEY, JSON.stringify(allMarks));
        syncMarks(allMarks);
    }

    function mergeMarks(localMarks, remoteMarks) {
        const merged = { ...remoteMarks };
        Object.entries(localMarks).forEach(([file, words]) => {
            merged[file] = [...new Set([...(merged[file] || []), ...(Array.isArray(words) ? words : [])])];
        });
        return merged;
    }

    async function syncMarks(marks = readAllMarks()) {
        if (!supabaseClient || !currentUser) return;
        const { error } = await supabaseClient.from("user_marks").upsert({
            user_id: currentUser.id,
            marks,
            updated_at: new Date().toISOString()
        });
        accountStatus.textContent = error ? "Could not sync marks" : `Synced as ${currentUser.email}`;
    }

    async function loadAccountMarks() {
        const { data: row, error } = await supabaseClient
            .from("user_marks")
            .select("marks")
            .eq("user_id", currentUser.id)
            .maybeSingle();
        if (error) {
            accountStatus.textContent = "Could not load synced marks";
            return;
        }
        const migratedUsers = JSON.parse(localStorage.getItem(MIGRATED_USERS_KEY) || "[]");
        const marks = migratedUsers.includes(currentUser.id)
            ? (row?.marks || {})
            : mergeMarks(readAllMarks(), row?.marks || {});
        localStorage.setItem(MARKS_STORAGE_KEY, JSON.stringify(marks));
        await syncMarks(marks);
        if (!migratedUsers.includes(currentUser.id)) {
            localStorage.setItem(MIGRATED_USERS_KEY, JSON.stringify([...migratedUsers, currentUser.id]));
        }
        applyStudyMode(studyMode);
    }

    function showUser(user) {
        currentUser = user;
        accountButton.hidden = Boolean(user);
        logoutButton.hidden = !user;
        accountStatus.textContent = user ? `Synced as ${user.email}` : "Marks saved on this device";
    }

    async function initializeAuth() {
        if (!supabaseClient) {
            accountStatus.textContent = "Cloud sync needs setup";
            return;
        }
        const { data } = await supabaseClient.auth.getSession();
        showUser(data.session?.user || null);
        if (currentUser) await loadAccountMarks();
        supabaseClient.auth.onAuthStateChange((_event, session) => showUser(session?.user || null));
    }

    function updateMarkedUI() {
        const markedWords = getMarkedWords();
        const currentWord = keys[index];
        const isMarked = Boolean(currentWord && markedWords.includes(currentWord));

        markedWordsButton.textContent = `Marked (${markedWords.length})`;
        markedSummary.textContent = `${markedWords.length} marked in this chapter`;
        allWordsButton.classList.toggle("active", studyMode === "all");
        markedWordsButton.classList.toggle("active", studyMode === "marked");
        markButton.disabled = !currentWord;
        markButton.classList.toggle("marked", isMarked);
        markButton.innerHTML = isMarked
            ? '<span aria-hidden="true">★</span> Unmark word'
            : '<span aria-hidden="true">☆</span> Mark word';
    }

    function resetEvaluation() {
        index = 0;
        correctCount = 0;
        wrongCount = 0;
        unansweredCount = 0;
        currentAnswered = false;
        sessionResults = new Map();
        updateScore();
    }

    function applyStudyMode(mode) {
        studyMode = mode;
        keys = mode === "marked"
            ? allKeys.filter((word) => getMarkedWords().includes(word))
            : [...allKeys];
        resetEvaluation();
        updateDisplay();
        updateMarkedUI();
    }

    function updateDisplay() {
        if (!keys.length) {
            wordElement.textContent = studyMode === "marked"
                ? "No marked words in this chapter"
                : "Select a vocabulary set";
            answerElement.textContent = studyMode === "marked"
                ? "Mark words in All words mode, then study them here."
                : "The answer will appear here";
            progressElement.textContent = "0 / 0";
            nextWordPreview.textContent = "Choose a chapter";
            nextProgressPreview.textContent = "0 / 0";
            nextButton.disabled = true;
            previousButton.disabled = true;
            markButton.disabled = true;
            updateMarkedUI();
            return;
        }

        wordElement.textContent = keys[index];
        answerElement.textContent = "?";
        answerElement.classList.add("answer-hidden");
        progressElement.textContent = `${index + 1} / ${keys.length}`;
        nextWordPreview.textContent = keys[index + 1] || "End of chapter";
        nextProgressPreview.textContent = index + 1 < keys.length
            ? `${index + 2} / ${keys.length}`
            : `${keys.length} / ${keys.length}`;
        currentAnswered = ["right", "wrong"].includes(sessionResults.get(keys[index]));
        nextButton.disabled = false;
        previousButton.disabled = index === 0;
        resetCardPosition(swipeAnimating);
        updateMarkedUI();
    }

    function updateScore() {
        const answeredCount = correctCount + wrongCount;
        const rightPercentage = answeredCount
            ? ((correctCount / answeredCount) * 100).toFixed(1)
            : "0";

        document.getElementById("total-words").textContent = keys.length;
        document.getElementById("correct-count").textContent = correctCount;
        document.getElementById("wrong-count").textContent = wrongCount;
        document.getElementById("unanswered-count").textContent = unansweredCount;
        document.getElementById("right-percentage").textContent = `${rightPercentage}%`;
        document.getElementById("score-mini").textContent = `${correctCount} correct · ${rightPercentage}%`;
    }

    scoreToggle.addEventListener("click", () => {
        const isCollapsed = scorePanel.classList.toggle("collapsed");
        scoreToggle.setAttribute("aria-expanded", String(!isCollapsed));
    });

    window.loadJSONP = (fetchedData) => {
        data = fetchedData;
        allKeys = Object.keys(data);
        applyStudyMode(studyMode);
        resetTimer();
    };

    function loadFile(fileName, selectedButton) {
        activeFile = fileName;
        studyMode = "all";
        document.getElementById("jsonp-script")?.remove();
        document.querySelectorAll("#file-list .chapter-button").forEach((button) => {
            button.classList.toggle("active", button === selectedButton);
        });
        document.querySelectorAll("#file-list details").forEach((group) => {
            group.classList.toggle("group-has-active", group.contains(selectedButton));
        });

        const script = document.createElement("script");
        script.src = encodeURI(fileName);
        script.id = "jsonp-script";
        script.onerror = () => {
            fileStatus.textContent = `Could not load ${fileName}.`;
        };
        document.body.appendChild(script);
    }

    function buildVocabularyList() {
        fileList.replaceChildren();

        const groups = [
            { name: "A1", description: "Beginner", matches: (file) => file.startsWith("A1 ") },
            { name: "A2", description: "Elementary", matches: (file) => file.startsWith("A2 ") },
            { name: "B1", description: "Intermediate", matches: (file) => file.startsWith("B1 ") },
            { name: "Articles", description: "Reading practice", matches: (file) => file.startsWith("Article ") }
        ];

        groups.forEach((group) => {
            const files = vocabularyFiles.filter(group.matches);
            const groupItem = document.createElement("li");
            groupItem.className = "vocabulary-group";

            const details = document.createElement("details");
            details.open = false;
            details.addEventListener("toggle", () => {
                if (!details.open) return;
                fileList.querySelectorAll("details[open]").forEach((openGroup) => {
                    if (openGroup !== details) openGroup.open = false;
                });
            });
            const summary = document.createElement("summary");
            summary.innerHTML = `<span><strong>${group.name}</strong><small>${group.description}</small></span><span class="group-count">${files.length}</span>`;
            details.appendChild(summary);

            const chapterList = document.createElement("ul");
            chapterList.className = "chapter-list";
            files.forEach((file) => {
                const listItem = document.createElement("li");
                const button = document.createElement("button");
                button.className = "chapter-button";
                const fullName = file.replace(/\.js$/i, "").replaceAll("_", " ");
                button.textContent = group.name === "Articles"
                    ? fullName
                    : fullName.replace(`${group.name} `, "");
                button.title = `Study ${fullName}`;
                button.addEventListener("click", () => loadFile(file, button));
                listItem.appendChild(button);
                chapterList.appendChild(listItem);

            });

            details.appendChild(chapterList);
            groupItem.appendChild(details);
            fileList.appendChild(groupItem);
        });

        const firstButton = fileList.querySelector(".chapter-button");
        if (firstButton) loadFile(vocabularyFiles[0], firstButton);

        fileStatus.textContent = `${vocabularyFiles.length} vocabulary sets`;
    }

    function toggleCurrentMark() {
        const currentWord = keys[index];
        if (!currentWord || !activeFile) return;

        const markedWords = getMarkedWords();
        const isMarked = markedWords.includes(currentWord);
        const updatedMarks = isMarked
            ? markedWords.filter((word) => word !== currentWord)
            : [...markedWords, currentWord];
        saveMarkedWords(updatedMarks);

        if (studyMode === "marked" && isMarked) {
            keys = keys.filter((word) => word !== currentWord);
            if (index >= keys.length) index = Math.max(0, keys.length - 1);
            updateScore();
            updateDisplay();
            return;
        }

        updateMarkedUI();
    }

    markButton.addEventListener("click", toggleCurrentMark);

    allWordsButton.addEventListener("click", () => {
        if (studyMode !== "all") applyStudyMode("all");
    });

    markedWordsButton.addEventListener("click", () => {
        if (studyMode !== "marked") applyStudyMode("marked");
    });

    accountButton.addEventListener("click", () => {
        authMessage.textContent = supabaseClient
            ? ""
            : "Cloud login is not connected yet. Add your Supabase URL and anon key in supabase-config.js.";
        authDialog.showModal();
    });
    document.getElementById("auth-close").addEventListener("click", () => authDialog.close());

    authForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (!supabaseClient) {
            authMessage.textContent = "Login cannot start until Supabase is connected in supabase-config.js.";
            return;
        }
        authMessage.textContent = "Logging in...";
        const { data, error } = await supabaseClient.auth.signInWithPassword({
            email: document.getElementById("auth-email").value,
            password: document.getElementById("auth-password").value
        });
        if (error) {
            authMessage.textContent = error.message;
            return;
        }
        showUser(data.user);
        await loadAccountMarks();
        authDialog.close();
    });

    document.getElementById("signup-button").addEventListener("click", async () => {
        const usernameInput = document.getElementById("auth-username");
        if (!authForm.reportValidity()) return;
        if (!supabaseClient) {
            authMessage.textContent = "Account creation cannot start until Supabase is connected in supabase-config.js.";
            return;
        }
        authMessage.textContent = "Creating account...";
        const { data, error } = await supabaseClient.auth.signUp({
            email: document.getElementById("auth-email").value,
            password: document.getElementById("auth-password").value,
            options: {
                data: usernameInput.value.trim()
                    ? { username: usernameInput.value.trim() }
                    : {}
            }
        });
        if (error) {
            authMessage.textContent = error.message;
            return;
        }
        authMessage.textContent = data.session
            ? "Account created. Your marks are syncing."
            : "Account created. Check your email to confirm, then log in.";
        if (data.session) {
            showUser(data.user);
            await loadAccountMarks();
            authDialog.close();
        }
    });

    logoutButton.addEventListener("click", async () => {
        await supabaseClient.auth.signOut();
        localStorage.removeItem(MARKS_STORAGE_KEY);
        showUser(null);
        applyStudyMode(studyMode);
    });

    function recordAnswer(isCorrect) {
        if (currentAnswered || !keys.length) return;
        if (sessionResults.get(keys[index]) === "skipped") unansweredCount--;
        currentAnswered = true;
        if (isCorrect) correctCount++;
        else wrongCount++;
        sessionResults.set(keys[index], isCorrect ? "right" : "wrong");
        updateScore();
    }

    function goToNextWord() {
        if (!keys.length) return;

        if (!sessionResults.has(keys[index])) {
            unansweredCount++;
            sessionResults.set(keys[index], "skipped");
            updateScore();
        }

        if (index >= keys.length - 1) {
            nextButton.disabled = true;
            answerElement.classList.remove("answer-hidden");
            answerElement.textContent = "Set complete";
            progressElement.textContent = `${keys.length} / ${keys.length}`;
            return;
        }

        index++;
        updateDisplay();
    }

    function goToPreviousWord() {
        if (!keys.length || index === 0) return;
        index--;
        updateDisplay();
    }

    nextButton.addEventListener("click", goToNextWord);
    previousButton.addEventListener("click", goToPreviousWord);

    let swipeStartX = 0;
    let swipeDistance = 0;
    let activeCardPointer = null;
    let swipeStartedOnAnswer = false;
    let swipeAnimating = false;

    function resetCardPosition(instant = false) {
        cardPanel.classList.toggle("no-card-transition", instant);
        cardPanel.classList.remove("is-dragging", "swipe-correct", "swipe-wrong");
        cardPanel.style.transform = "";
        cardPanel.style.opacity = "";
        if (instant) {
            void cardPanel.offsetWidth;
            window.requestAnimationFrame(() => {
                cardPanel.classList.remove("no-card-transition");
            });
        }
    }

    cardPanel.addEventListener("pointerdown", (event) => {
        if (!keys.length || swipeAnimating || event.target.closest("button")) return;
        if (event.pointerType === "mouse" && event.button !== 0) return;
        activeCardPointer = event.pointerId;
        swipeStartX = event.clientX;
        swipeDistance = 0;
        swipeStartedOnAnswer = answerElement.contains(event.target);
        cardPanel.classList.add("is-dragging");
        cardPanel.setPointerCapture(event.pointerId);
    });

    cardPanel.addEventListener("pointermove", (event) => {
        if (event.pointerId !== activeCardPointer) return;
        swipeDistance = event.clientX - swipeStartX;
        const rotation = Math.max(-4, Math.min(4, swipeDistance / 35));
        cardPanel.style.transform = `translateX(${swipeDistance}px) rotate(${rotation}deg)`;
        cardPanel.classList.toggle("swipe-correct", swipeDistance > 25);
        cardPanel.classList.toggle("swipe-wrong", swipeDistance < -25);
    });

    function finishCardSwipe(event, cancelled = false) {
        if (event.pointerId !== activeCardPointer) return;
        activeCardPointer = null;
        cardPanel.classList.remove("is-dragging");

        if (!cancelled && Math.abs(swipeDistance) >= Math.min(90, cardPanel.offsetWidth * 0.2)) {
            const isCorrect = swipeDistance > 0;
            swipeAnimating = true;
            cardPanel.classList.add(isCorrect ? "swipe-correct" : "swipe-wrong");
            cardPanel.style.transform = `translateX(${isCorrect ? 110 : -110}vw) rotate(${isCorrect ? 8 : -8}deg)`;
            cardPanel.style.opacity = "0";
            recordAnswer(isCorrect);
            window.setTimeout(() => {
                goToNextWord();
                swipeAnimating = false;
            }, 230);
            return;
        }

        if (!cancelled && Math.abs(swipeDistance) < 12 && swipeStartedOnAnswer) {
            answerElement.textContent = data[keys[index]];
            answerElement.classList.remove("answer-hidden");
        }
        resetCardPosition();
    }

    cardPanel.addEventListener("pointerup", (event) => finishCardSwipe(event));
    cardPanel.addEventListener("pointercancel", (event) => finishCardSwipe(event, true));

    function formatTime(seconds) {
        const hours = String(Math.floor(seconds / 3600)).padStart(2, "0");
        const minutes = String(Math.floor((seconds % 3600) / 60)).padStart(2, "0");
        const secs = String(seconds % 60).padStart(2, "0");
        return `${hours}:${minutes}:${secs}`;
    }

    function startTimer() {
        if (isTimerRunning) return;
        timer = setInterval(() => {
            secondsElapsed++;
            document.getElementById("timer").textContent = formatTime(secondsElapsed);
        }, 1000);
        isTimerRunning = true;
    }

    function stopTimer() {
        clearInterval(timer);
        isTimerRunning = false;
    }

    function resetTimer() {
        stopTimer();
        secondsElapsed = 0;
        document.getElementById("timer").textContent = formatTime(secondsElapsed);
    }

    document.getElementById("start-timer").addEventListener("click", startTimer);
    document.getElementById("stop-timer").addEventListener("click", stopTimer);
    document.getElementById("reset-timer").addEventListener("click", resetTimer);

    updateDisplay();
    updateScore();
    buildVocabularyList();
    initializeAuth();
});
