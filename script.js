/* script.js */

class SoundGenerator {
    constructor() {
        this.context = null;
        this.gainNode = null;
        this.activeNodes = []; // Храним активные узлы, чтобы останавливать их
        this.volume = 0.5;
        this.currentType = 'rain'; // Тип звука по умолчанию
    }

    init() {
        if (!this.context) {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            this.context = new AudioContext();
            this.gainNode = this.context.createGain();
            this.gainNode.connect(this.context.destination);
        }
    }

    // Вспомогательная функция для создания шума
    createNoiseBuffer() {
        const bufferSize = 2 * this.context.sampleRate;
        const buffer = this.context.createBuffer(1, bufferSize, this.context.sampleRate);
        const output = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            // Создаем розовый шум (упрощенно) для мягкости
            const white = Math.random() * 2 - 1;
            output[i] = (lastOut + (0.02 * white)) / 1.02;
            lastOut = output[i];
            output[i] *= 3.5; 
        }
        return buffer;
    }

    play(type) {
        this.init();
        if (this.context.state === 'suspended') this.context.resume();
        
        this.stop(); // Останавливаем предыдущий звук перед запуском нового
        this.currentType = type || this.currentType;

        // Плавный старт
        this.gainNode.gain.cancelScheduledValues(this.context.currentTime);
        this.gainNode.gain.setValueAtTime(0, this.context.currentTime);
        this.gainNode.gain.linearRampToValueAtTime(this.volume, this.context.currentTime + 1);

        switch (this.currentType) {
            case 'rain':
                this.playNoise(400, 'lowpass'); // Глухой шум
                break;
            case 'wind':
                this.playNoise(600, 'bandpass'); // Свистящий шум
                break;
            case 'sea':
                this.playNoise(150, 'lowpass'); // Глубокий гул
                break;
            case 'drone':
                this.playDrone(); // Тональный звук
                break;
        }
    }

    playNoise(freq, filterType) {
        const bufferSize = 2 * this.context.sampleRate;
        const buffer = this.context.createBuffer(1, bufferSize, this.context.sampleRate);
        const output = buffer.getChannelData(0);
        
        // Генерация белого шума
        for (let i = 0; i < bufferSize; i++) {
            output[i] = Math.random() * 2 - 1;
        }

        const noise = this.context.createBufferSource();
        noise.buffer = buffer;
        noise.loop = true;

        const filter = this.context.createBiquadFilter();
        filter.type = filterType;
        filter.frequency.value = freq;

        noise.connect(filter);
        filter.connect(this.gainNode);
        noise.start();

        this.activeNodes.push(noise, filter);
    }

    playDrone() {
        // Создаем два осциллятора для эффекта "биения" (binaural beats)
        const osc1 = this.context.createOscillator();
        const osc2 = this.context.createOscillator();
        
        osc1.type = 'sine';
        osc2.type = 'triangle';

        osc1.frequency.value = 150; // Базовая частота (Гц)
        osc2.frequency.value = 152; // Чуть сдвинутая частота для пульсации

        // Смягчаем звук
        const filter = this.context.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 200;

        osc1.connect(filter);
        osc2.connect(filter);
        filter.connect(this.gainNode);

        osc1.start();
        osc2.start();

        this.activeNodes.push(osc1, osc2, filter);
    }

    stop() {
        this.activeNodes.forEach(node => {
            try { node.stop(); } catch(e){}
            try { node.disconnect(); } catch(e){}
        });
        this.activeNodes = [];
    }

    pause() {
        // Плавное затухание
        if(this.gainNode) {
            const ct = this.context.currentTime;
            this.gainNode.gain.cancelScheduledValues(ct);
            this.gainNode.gain.setValueAtTime(this.gainNode.gain.value, ct);
            this.gainNode.gain.linearRampToValueAtTime(0, ct + 0.5);
            
            setTimeout(() => {
                this.stop();
            }, 500);
        }
    }

    setVolume(val) {
        this.volume = val;
        if (this.gainNode) {
            this.gainNode.gain.setTargetAtTime(val, this.context.currentTime, 0.1);
        }
    }
}

/* --- UI Logic --- */
const timerDisplay = document.querySelector('.timer-display');
const startBtn = document.getElementById('startBtn');
const taskInput = document.getElementById('taskInput');
const volumeSlider = document.getElementById('volume');
const timeBtns = document.querySelectorAll('.time-btn');
const soundSelect = document.getElementById('soundSelect');

const soundGen = new SoundGenerator();
let isRunning = false;
let worker = null;

if (window.Worker) {
    worker = new Worker('worker.js');
    worker.onmessage = function(e) {
        const data = e.data;
        if (data.type === 'tick') updateDisplay(data.time);
        else if (data.type === 'complete') timerComplete();
    };
}

// 1. Логика кнопок времени
timeBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        if (isRunning) return; // Не меняем время, если таймер идет
        
        // Визуальное переключение активной кнопки
        timeBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');

        // Отправляем новое время воркеру
        const minutes = parseInt(btn.dataset.time);
        worker.postMessage({ command: 'setTime', minutes: minutes });
    });
});

// 2. Логика смены звука на лету
soundSelect.addEventListener('change', (e) => {
    if (isRunning) {
        soundGen.play(e.target.value); // Если работает, перезапускаем с новым звуком
    } else {
        soundGen.currentType = e.target.value; // Просто запоминаем выбор
    }
});

volumeSlider.addEventListener('input', (e) => soundGen.setVolume(e.target.value));

startBtn.addEventListener('click', () => {
    if (!isRunning) startTimer();
    else pauseTimer();
});

function startTimer() {
    if (!taskInput.value.trim()) taskInput.value = "Поток...";
    
    isRunning = true;
    startBtn.textContent = 'Pause Focus';
    startBtn.style.opacity = '0.9';
    taskInput.disabled = true;
    taskInput.style.borderBottomColor = 'transparent';

    // Передаем выбранный тип звука
    soundGen.play(soundSelect.value);
    
    // ВАЖНО: Команда теперь объект
    worker.postMessage({ command: 'start' });
}

function pauseTimer() {
    isRunning = false;
    startBtn.textContent = 'Resume Focus';
    startBtn.style.opacity = '1';
    taskInput.disabled = false;
    taskInput.style.borderBottomColor = ''; 

    soundGen.pause();
    worker.postMessage({ command: 'pause' });
}

function timerComplete() {
    isRunning = false;
    startBtn.textContent = 'Start New Focus';
    taskInput.disabled = false;
    soundGen.pause();
    alert("Время вышло!");
    worker.postMessage({ command: 'reset' });
}

function updateDisplay(seconds) {
    const minutes = Math.floor(seconds / 60);
    const remSeconds = seconds % 60;
    const displayMin = minutes < 10 ? `0${minutes}` : minutes;
    const displaySec = remSeconds < 10 ? `0${remSeconds}` : remSeconds;
    timerDisplay.textContent = `${displayMin}:${displaySec}`;
    document.title = `${displayMin}:${displaySec} - Zen Flow`;
}