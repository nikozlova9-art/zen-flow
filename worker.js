/* worker.js */
let timerInterval = null;
let timeLeft = 25 * 60; 
let defaultTime = 25 * 60; // Храним выбранное время

self.onmessage = function(e) {
    const data = e.data;
    const command = data.command; // Теперь мы ждем объект, а не просто строку

    if (command === 'setTime') {
        // Устанавливаем новое время (в минутах)
        defaultTime = data.minutes * 60;
        timeLeft = defaultTime;
        // Сразу сообщаем интерфейсу новое время
        self.postMessage({ type: 'tick', time: timeLeft });
    }
    else if (command === 'start') {
        if (!timerInterval) {
            timerInterval = setInterval(() => {
                if (timeLeft > 0) {
                    timeLeft--;
                    self.postMessage({ type: 'tick', time: timeLeft });
                } else {
                    clearInterval(timerInterval);
                    timerInterval = null;
                    self.postMessage({ type: 'complete' });
                }
            }, 1000);
        }
    } 
    else if (command === 'pause') {
        clearInterval(timerInterval);
        timerInterval = null;
    } 
    else if (command === 'reset') {
        clearInterval(timerInterval);
        timerInterval = null;
        timeLeft = defaultTime; // Сбрасываем к выбранной длительности
        self.postMessage({ type: 'tick', time: timeLeft });
    }
};