// app.js
document.addEventListener('DOMContentLoaded', () => {
    const apiKeyInput = document.getElementById('api-key-input');
    const saveKeyBtn = document.getElementById('save-key-btn');
    const startBtn = document.getElementById('start-btn');
    const demoBtn = document.getElementById('demo-btn');
    const statusDot = document.getElementById('status-dot');
    const statusText = document.getElementById('status-text');
    const canvas = document.getElementById('audio-visualizer');
    const canvasCtx = canvas.getContext('2d');
    const overlayText = document.getElementById('visualizer-overlay');
    const resultsPanel = document.getElementById('results-panel');
    
    const eqList = document.getElementById('eq-list');
    const aiInsightText = document.getElementById('ai-insight-text');
    const eqChart = document.getElementById('eq-chart');
    const eqChartCtx = eqChart.getContext('2d');

    let audioCtx;
    let analyser;
    let microphone;
    let dataArray;
    let maxHoldArray;
    let bufferLength;
    let animationId;
    let isCalibrating = false;

    let geminiResponseData = null;
    let demoOscillator = null;
    let demoFilters = [];
    let isDemoPlaying = false;
    let geminiApiKey = '';

    // Disable start button until key is provided
    startBtn.disabled = true;

    saveKeyBtn.addEventListener('click', () => {
        const key = apiKeyInput.value.trim();
        if (key) {
            geminiApiKey = key;
            startBtn.disabled = false;
            saveKeyBtn.textContent = 'Saved!';
            saveKeyBtn.classList.remove('secondary-btn');
            saveKeyBtn.classList.add('primary-btn');
            setTimeout(() => {
                saveKeyBtn.textContent = 'Save';
                saveKeyBtn.classList.add('secondary-btn');
                saveKeyBtn.classList.remove('primary-btn');
            }, 2000);
        } else {
            alert('Please enter a valid API key.');
        }
    });

    function resizeCanvas() {
        canvas.width = canvas.parentElement.clientWidth;
        canvas.height = canvas.parentElement.clientHeight;
        eqChart.width = eqChart.parentElement.clientWidth;
        eqChart.height = eqChart.parentElement.clientHeight;
    }
    
    window.addEventListener('resize', resizeCanvas);
    resizeCanvas();

    startBtn.addEventListener('click', async () => {
        if (!geminiApiKey) {
            alert('Please save your Google AI Studio API Key first.');
            return;
        }
        if (isCalibrating) return;
        
        try {
            await startCalibration();
        } catch (error) {
            console.error('Calibration failed:', error);
            statusText.textContent = `Error: ${error.message}`;
            statusDot.className = 'dot';
            startBtn.disabled = false;
        }
    });

    demoBtn.addEventListener('click', toggleDemo);

    async function startCalibration() {
        isCalibrating = true;
        startBtn.disabled = true;
        demoBtn.disabled = true;
        resultsPanel.classList.add('hidden');
        overlayText.style.opacity = '0';
        
        statusText.textContent = 'Requesting Microphone...';
        statusDot.className = 'dot active';
        
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 2048;
        
        microphone = audioCtx.createMediaStreamSource(stream);
        microphone.connect(analyser);
        
        bufferLength = analyser.frequencyBinCount;
        dataArray = new Uint8Array(bufferLength);
        maxHoldArray = new Uint8Array(bufferLength);

        drawVisualizer();

        statusText.textContent = 'Playing Test Sweep... (Analyzing)';
        statusDot.className = 'dot recording';
        
        await playTestSweep(audioCtx);

        statusText.textContent = 'Processing with Gemini API...';
        statusDot.className = 'dot active';
        cancelAnimationFrame(animationId);
        
        stream.getTracks().forEach(track => track.stop());
        
        // Process data
        const bandData = extractFrequencyBands(maxHoldArray, audioCtx.sampleRate, analyser.fftSize);
        geminiResponseData = await fetchGeminiAnalysis(bandData);
        
        if (geminiResponseData) {
            displayResults(geminiResponseData);
            statusText.textContent = 'Calibration Complete';
        } else {
            statusText.textContent = 'Calibration Failed - API Error';
        }

        statusDot.className = 'dot';
        startBtn.textContent = 'Recalibrate';
        startBtn.disabled = false;
        demoBtn.disabled = !geminiResponseData;
        isCalibrating = false;
    }

    function playTestSweep(context) {
        return new Promise(resolve => {
            const oscillator = context.createOscillator();
            const gainNode = context.createGain();
            
            oscillator.type = 'sine';
            
            oscillator.frequency.setValueAtTime(20, context.currentTime);
            oscillator.frequency.exponentialRampToValueAtTime(20000, context.currentTime + 3);
            
            gainNode.gain.setValueAtTime(0.1, context.currentTime);
            gainNode.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 2.9);
            
            oscillator.connect(gainNode);
            gainNode.connect(context.destination);
            
            oscillator.start();
            oscillator.stop(context.currentTime + 3);
            
            oscillator.onended = () => resolve();
        });
    }

    function drawVisualizer() {
        if (!isCalibrating) return;
        
        animationId = requestAnimationFrame(drawVisualizer);
        analyser.getByteFrequencyData(dataArray);

        // Track maximum volume per frequency band over time
        for (let i = 0; i < bufferLength; i++) {
            if (dataArray[i] > maxHoldArray[i]) {
                maxHoldArray[i] = dataArray[i];
            }
        }

        canvasCtx.fillStyle = 'rgba(0, 0, 0, 0.2)';
        canvasCtx.fillRect(0, 0, canvas.width, canvas.height);

        const barWidth = (canvas.width / bufferLength) * 2.5;
        let x = 0;

        for (let i = 0; i < bufferLength; i++) {
            const barHeight = dataArray[i] / 255 * canvas.height;
            
            const gradient = canvasCtx.createLinearGradient(0, canvas.height, 0, canvas.height - barHeight);
            gradient.addColorStop(0, '#3b82f6');
            gradient.addColorStop(1, '#a78bfa');
            
            canvasCtx.fillStyle = gradient;
            canvasCtx.fillRect(x, canvas.height - barHeight, barWidth, barHeight);

            x += barWidth + 1;
        }
    }

    function extractFrequencyBands(maxArray, sampleRate, fftSize) {
        const binSize = sampleRate / fftSize;
        const targetBands = [60, 250, 1000, 4000, 10000];
        const bandLevels = {};

        targetBands.forEach(freq => {
            const binIndex = Math.floor(freq / binSize);
            // Average nearby bins
            let sum = 0;
            let count = 0;
            for(let i = Math.max(0, binIndex - 2); i <= Math.min(maxArray.length - 1, binIndex + 2); i++) {
                sum += maxArray[i];
                count++;
            }
            // Normalize to 0-100 scale approximately
            bandLevels[freq] = Math.round((sum / count) / 255 * 100); 
        });
        
        return bandLevels;
    }

    async function fetchGeminiAnalysis(bandData) {
        const prompt = `
You are a master acoustic engineer. I have recorded a frequency response sweep in a room. 
Here are the relative peak volume levels (0-100 scale) recorded at specific frequency bands during the sweep:
- 60 Hz (Sub Bass): ${bandData[60]}
- 250 Hz (Low Mid/Mud): ${bandData[250]}
- 1000 Hz (Midrange): ${bandData[1000]}
- 4000 Hz (Presence): ${bandData[4000]}
- 10000 Hz (Air/Highs): ${bandData[10000]}

Analyze these levels to find anomalies (e.g., if 60Hz is much higher than 1000Hz, there's a bass buildup).
Suggest a corrective Parametric EQ profile to flatten the room response. Provide 5 EQ points matching the bands above.
Gain should be between -12dB and +12dB. Q value usually between 0.5 and 2.0.

You MUST return your response ONLY as a raw JSON object with the following schema:
{
  "profile": [
    { "freq": 60, "gain": number, "q": number, "label": "Sub Bass" },
    { "freq": 250, "gain": number, "q": number, "label": "Mud Area" },
    { "freq": 1000, "gain": number, "q": number, "label": "Midrange" },
    { "freq": 4000, "gain": number, "q": number, "label": "Presence" },
    { "freq": 10000, "gain": number, "q": number, "label": "Air" }
  ],
  "insight": "A 2-sentence explanation of what you found and why you made these EQ choices."
}
`;

        try {
            const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiApiKey}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contents: [{ parts: [{ text: prompt }] }],
                    generationConfig: {
                        temperature: 0.2,
                        responseMimeType: "application/json"
                    }
                })
            });

            if (!response.ok) {
                throw new Error(`HTTP Error: ${response.status}`);
            }

            const data = await response.json();
            const textResponse = data.candidates[0].content.parts[0].text;
            
            // Extract JSON substring robustly
            let cleanJson = textResponse;
            const startIndex = cleanJson.indexOf('{');
            const endIndex = cleanJson.lastIndexOf('}');
            if (startIndex !== -1 && endIndex !== -1) {
                cleanJson = cleanJson.substring(startIndex, endIndex + 1);
            }
            return JSON.parse(cleanJson);
        } catch (error) {
            console.error("Gemini API Error:", error);
            alert("Failed to communicate with Gemini API. Check your API key and console logs.");
            return null;
        }
    }

    function displayResults(data) {
        resultsPanel.classList.remove('hidden');
        
        // Ensure data is robust
        const profile = data.profile || data.Profile || [];
        
        eqList.innerHTML = '';
        if (profile.length === 0) {
            eqList.innerHTML = '<li>Error parsing profile from AI</li>';
        } else {
            profile.forEach(eq => {
                const li = document.createElement('li');
                const sign = eq.gain > 0 ? '+' : '';
                li.innerHTML = `
                    <span><strong>${eq.freq} Hz</strong> <span style="color: var(--text-muted); font-size: 0.85em;">(${eq.label || ''})</span></span>
                    <span style="color: ${eq.gain > 0 ? '#10b981' : '#ef4444'}; font-weight: 600;">${sign}${eq.gain} dB</span>
                `;
                eqList.appendChild(li);
            });
        }

        aiInsightText.textContent = data.insight || data.Insight || "No insight provided.";
        
        // Wait a frame for the DOM to update so canvas gets its new dimensions before drawing
        setTimeout(() => {
            resizeCanvas();
            drawEQChart(profile);
        }, 50);
    }

    function drawEQChart(profile) {
        eqChartCtx.clearRect(0, 0, eqChart.width, eqChart.height);
        
        const centerY = eqChart.height / 2;
        eqChartCtx.beginPath();
        eqChartCtx.moveTo(0, centerY);
        eqChartCtx.lineTo(eqChart.width, centerY);
        eqChartCtx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
        eqChartCtx.stroke();
        
        eqChartCtx.beginPath();
        eqChartCtx.moveTo(0, centerY);
        
        const step = eqChart.width / (profile.length - 1);
        
        profile.forEach((eq, index) => {
            const x = index * step;
            const y = centerY - (eq.gain * 10); 
            
            if (index === 0) eqChartCtx.moveTo(x, y);
            else eqChartCtx.lineTo(x, y);
            
            eqChartCtx.fillStyle = '#60a5fa';
            eqChartCtx.beginPath();
            eqChartCtx.arc(x, y, 4, 0, Math.PI * 2);
            eqChartCtx.fill();
        });
        
        eqChartCtx.strokeStyle = '#3b82f6';
        eqChartCtx.lineWidth = 3;
        eqChartCtx.stroke();
    }

    function toggleDemo() {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        
        if (isDemoPlaying) {
            demoOscillator.stop();
            demoBtn.textContent = 'Test EQ Demo';
            demoBtn.classList.remove('primary-btn');
            demoBtn.classList.add('secondary-btn');
            isDemoPlaying = false;
        } else {
            playDemoWithEQ();
            demoBtn.textContent = 'Stop Demo';
            demoBtn.classList.remove('secondary-btn');
            demoBtn.classList.add('primary-btn');
            isDemoPlaying = true;
        }
    }

    function playDemoWithEQ() {
        demoOscillator = audioCtx.createOscillator();
        demoOscillator.type = 'sawtooth';
        demoOscillator.frequency.setValueAtTime(100, audioCtx.currentTime);
        demoOscillator.frequency.exponentialRampToValueAtTime(5000, audioCtx.currentTime + 5);
        
        demoFilters = geminiResponseData.profile.map(eq => {
            const filter = audioCtx.createBiquadFilter();
            filter.type = 'peaking';
            filter.frequency.value = eq.freq;
            filter.Q.value = eq.q;
            filter.gain.value = eq.gain;
            return filter;
        });
        
        const gainNode = audioCtx.createGain();
        gainNode.gain.value = 0.05;
        
        demoOscillator.connect(demoFilters[0]);
        for (let i = 0; i < demoFilters.length - 1; i++) {
            demoFilters[i].connect(demoFilters[i+1]);
        }
        demoFilters[demoFilters.length - 1].connect(gainNode);
        gainNode.connect(audioCtx.destination);
        
        demoOscillator.start();
        
        demoOscillator.onended = () => {
            if (isDemoPlaying) {
                demoBtn.textContent = 'Test EQ Demo';
                demoBtn.classList.remove('primary-btn');
                demoBtn.classList.add('secondary-btn');
                isDemoPlaying = false;
            }
        };
        demoOscillator.stop(audioCtx.currentTime + 5);
    }
});
