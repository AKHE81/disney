/**
 * Disney Live TV Player - Simplified Version
 */
class DisneyLivePlayer {
    constructor() {
        // DOM Elements
        this.playerElement = document.getElementById('videoPlayer');
        this.currentTimeElement = document.getElementById('currentTime');
        this.scheduleListElement = document.getElementById('scheduleList');
        this.currentShowElement = document.getElementById('currentShow');
        this.importScheduleBtn = document.getElementById('importSchedule');
        this.scheduleFileInput = document.getElementById('scheduleFile');
        this.sampleScheduleBtn = document.getElementById('sampleSchedule');
        
        // Initialize video player
        this.player = videojs('videoPlayer', {
            controls: false, // Disable default controls
            autoplay: false,
            preload: 'auto',
            responsive: true,
            fluid: true,
            controlBar: {
                children: [
                    'playToggle',
                    'volumePanel',
                    'currentTimeDisplay',
                    'timeDivider',
                    'durationDisplay',
                    'progressControl',
                    'remainingTimeDisplay',
                    'fullscreenToggle'
                ]
            },
            html5: {
                vhs: {
                    overrideNative: true
                },
                nativeTextTracks: false
            },
            userActions: {
                hotkeys: function(event) {
                    // Only handle keyboard events when the player has focus
                    if (this.hasClass('vjs-has-started')) {
                        // Space key to play/pause
                        if (event.which === 32) {
                            event.preventDefault();
                            if (this.paused()) {
                                this.play();
                            } else {
                                this.pause();
                            }
                        }
                        // Left arrow for rewind 5 seconds
                        if (event.which === 37) {
                            event.preventDefault();
                            this.currentTime(Math.max(0, this.currentTime() - 5));
                        }
                        // Right arrow for forward 5 seconds
                        if (event.which === 39) {
                            event.preventDefault();
                            this.currentTime(Math.min(this.duration(), this.currentTime() + 5));
                        }
                        // F key for fullscreen
                        if (event.which === 70) {
                            event.preventDefault();
                            if (this.isFullscreen()) {
                                this.exitFullscreen();
                            } else {
                                this.requestFullscreen();
                            }
                        }
                    }
                }
            }
        });
        
        // Ensure controls are visible
        this.player.controlBar.show();
        
        // Add a small delay to ensure the player is fully initialized
        setTimeout(() => {
            this.player.controls(true);
            this.player.controlBar.show();
        }, 500);
        
        // Add custom style for better control bar visibility
        const style = document.createElement('style');
        style.textContent = `
            .video-js .vjs-control-bar {
                display: none !important; /* Hide default controls */
            }
            .video-js .vjs-control {
                color: #fff;
            }
            .video-js .vjs-play-progress {
                background-color: #00a8e1;
            }
            .video-js .vjs-slider {
                background-color: rgba(255, 255, 255, 0.3);
            }
            /* Custom controls styling */
            .custom-controls {
                background: rgba(0, 0, 0, 0.7) !important;
                padding: 10px 15px !important;
                border-radius: 0 0 8px 8px !important;
                display: flex !important;
                align-items: center !important;
                justify-content: center !important;
            }
            .control-btn {
                background: rgba(255, 255, 255, 0.1) !important;
                border: none !important;
                color: white !important;
                width: 40px !important;
                height: 40px !important;
                border-radius: 50% !important;
                margin: 0 5px !important;
                cursor: pointer !important;
                font-size: 16px !important;
                display: flex !important;
                align-items: center !important;
                justify-content: center !important;
                transition: all 0.2s ease !important;
            }
            .control-btn:hover {
                background: rgba(255, 255, 255, 0.2) !important;
                transform: scale(1.1) !important;
            }
            .time-display {
                color: white !important;
                font-family: 'Roboto', sans-serif !important;
                font-size: 14px !important;
                margin: 0 15px !important;
                min-width: 100px !important;
                text-align: center !important;
            }
        `;
        document.head.appendChild(style);

        // Initialize custom controls
        this.initializeCustomControls();

        // State
        this.schedule = [];
        this.currentItem = null;
        
        // Bind events
        this.importScheduleBtn.onclick = () => this.scheduleFileInput.click();
        this.scheduleFileInput.onchange = (e) => this.handleFileUpload(e);
        this.sampleScheduleBtn.onclick = () => this.loadSampleSchedule();
        
        // Initialize
        this.init();
    }

    init() {
        this.updateCurrentTime();
        setInterval(() => this.updateCurrentTime(), 1000);
        this.loadScheduleFromStorage();
        setInterval(() => this.update(), 30000);
        this.update();
    }

    updateCurrentTime() {
        const now = new Date();
        this.currentTimeElement.textContent = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    }

    update() {
        if (this.schedule.length === 0) {
            this.showMessage('Загрузите расписание, нажав кнопку "Загрузить расписание"', 'info');
            return;
        }
        
        const now = new Date();
        const currentDate = now.toDateString();
        const currentMinutes = now.getHours() * 60 + now.getMinutes();
        
        // Find current and upcoming items for today or specific dates
        const currentItem = this.schedule.find(item => {
            // Check if the item is for today or a specific date that matches today
            const isToday = item.date.toDateString() === currentDate;
            if (!isToday) return false;
            
            // Check if current time is within the show's time slot
            return currentMinutes >= item.startMinutes && 
                   currentMinutes < item.endMinutes;
        });
        
        // Find upcoming items (for today or future dates)
        const upcomingItems = this.schedule
            .filter(item => {
                // Show items for today that are in the future, or future dates
                const itemDate = new Date(item.date);
                itemDate.setHours(Math.floor(item.startMinutes / 60), item.startMinutes % 60, 0, 0);
                return itemDate > now;
            })
            .slice(0, 5);
        
        // Play current item if it's different from the last one
        if (currentItem && (!this.currentItem || currentItem.id !== this.currentItem.id)) {
            this.playScheduleItem(currentItem, now);
        }
        
        this.updateScheduleDisplay(currentItem, upcomingItems);
    }

    handleFileUpload(event) {
        const file = event.target.files[0];
        if (!file) return;
        
        // Check file type
        if (!file.name.endsWith('.txt')) {
            this.showError('Пожалуйста, загрузите текстовый файл (.txt)');
            return;
        }
        
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const content = e.target.result;
                if (!content.trim()) {
                    throw new Error('Файл пуст');
                }
                this.parseSchedule(content);
                this.saveScheduleToStorage();
                this.showMessage('Расписание успешно загружено!', 'success');
                this.update();
            } catch (error) {
                console.error('Ошибка при загрузке расписания:', error);
                this.showError(`Ошибка загрузки расписания: ${error.message || 'неверный формат файла'}`);
            }
        };
        reader.onerror = () => {
            this.showError('Ошибка при чтении файла');
        };
        reader.readAsText(file);
        this.scheduleFileInput.value = '';
    }

    parseSchedule(content) {
        const lines = content.split('\n')
            .filter(line => line.trim() && !line.trim().startsWith('#'));
        
        this.schedule = [];
        const now = new Date();
        
        lines.forEach((line, index) => {
            // Try to match both time and date format
            const timeMatch = line.match(/(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})\s+(https?:\/\/\S+)(?:\s*:\s*(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4}))?/);
            if (!timeMatch) return;
            
            const [, sh, sm, eh, em, url, day, month, year] = timeMatch;
            const startMinutes = parseInt(sh) * 60 + parseInt(sm);
            const endMinutes = parseInt(eh) * 60 + parseInt(em);
            
            // Parse date if provided, otherwise use current date
            let scheduleDate = new Date();
            if (day && month && year) {
                const fullYear = year.length === 2 ? parseInt(`20${year}`) : parseInt(year);
                scheduleDate = new Date(fullYear, parseInt(month) - 1, parseInt(day));
            }
            
            // Format date as DD.MM.YYYY for display
            const formattedDate = [
                String(scheduleDate.getDate()).padStart(2, '0'),
                String(scheduleDate.getMonth() + 1).padStart(2, '0'),
                scheduleDate.getFullYear()
            ].join('.');
            
            this.schedule.push({
                id: `item-${Date.now()}-${index}`,
                startTime: `${sh.padStart(2, '0')}:${sm}`,
                endTime: `${eh.padStart(2, '0')}:${em}`,
                startMinutes,
                endMinutes,
                date: scheduleDate,
                formattedDate,
                url: url.trim(),
                title: this.extractTitleFromUrl(url)
            });
        });
        
        // Sort by date and then by start time
        this.schedule.sort((a, b) => {
            if (a.date.getTime() !== b.date.getTime()) {
                return a.date - b.date;
            }
            return a.startMinutes - b.startMinutes;
        });
    }

    extractTitleFromUrl(url) {
        try {
            const urlObj = new URL(url);
            return urlObj.pathname.split('/').pop() || 'Без названия';
        } catch {
            return 'Без названия';
        }
    }

    playScheduleItem(item, currentTime = new Date()) {
        if (!item) return;
        
        this.currentItem = item;
        const startTime = new Date();
        startTime.setHours(Math.floor(item.startMinutes / 60), item.startMinutes % 60, 0, 0);
        const currentPosition = (currentTime - startTime) / 1000;
        
        this.player.src({
            src: item.url,
            type: this.getMimeType(item.url)
        });
        
        this.player.ready(() => {
            this.player.currentTime(Math.max(0, currentPosition));
            this.player.play().catch(console.error);
        });
        
        this.currentShowElement.textContent = `${item.title} (${item.startTime} - ${item.endTime})`;
    }

    updateScheduleDisplay(currentItem, upcomingItems) {
        if (this.schedule.length === 0) {
            this.scheduleListElement.innerHTML = `
                <div class="schedule-loading">
                    <p>Загрузите расписание или используйте пример</p>
                </div>`;
            return;
        }
        
        let html = '';
        
        if (currentItem) {
            const dateInfo = currentItem.formattedDate === new Date().toLocaleDateString('ru-RU', {day: '2-digit', month: '2-digit', year: 'numeric'}).replace(/\./g, '.')
                ? 'Сегодня' 
                : currentItem.formattedDate;
                
            html += `
                <div class="schedule-item current">
                    <span class="schedule-time">СЕЙЧАС</span>
                    <span class="schedule-title">${currentItem.title}</span>
                    <span class="schedule-duration">${currentItem.startTime} - ${currentItem.endTime}</span>
                    <span class="schedule-date">${dateInfo}</span>
                </div>
            `;
        }
        
        upcomingItems.forEach(item => {
            const itemDate = new Date(item.date);
            const isToday = itemDate.toDateString() === new Date().toDateString();
            const dateDisplay = isToday 
                ? 'Сегодня' 
                : item.formattedDate;
                
            html += `
                <div class="schedule-item">
                    <span class="schedule-time">${item.startTime}</span>
                    <span class="schedule-title">${item.title}</span>
                    <span class="schedule-duration">${item.endTime}</span>
                    <span class="schedule-date">${dateDisplay}</span>
                </div>
            `;
        });
        
        this.scheduleListElement.innerHTML = html || '<div class="schedule-loading">Нет запланированных передач</div>';
    }

    loadSampleSchedule() {
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        const tomorrowStr = [
            String(tomorrow.getDate()).padStart(2, '0'),
            String(tomorrow.getMonth() + 1).padStart(2, '0'),
            tomorrow.getFullYear()
        ].join('.');
        
        const sample = `# Пример расписания с датами
# Формат: ЧЧ:ММ-ЧЧ:ММ URL : ДД.ММ.ГГГГ
09:00-10:30 https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4 : ${tomorrowStr}
10:30-11:00 https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4 : ${tomorrowStr}
11:00-12:30 https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4 : ${tomorrowStr}

# Пример без даты (будет показано сегодня)
14:00-15:30 https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/WhatCarCanYouGetForAGrand.mp4`;
        
        try {
            this.parseSchedule(sample);
            this.saveScheduleToStorage();
            this.showMessage('Загружен пример расписания!', 'success');
            this.update();
        } catch (error) {
            this.showError('Ошибка загрузки примера');
        }
    }

    getMimeType(url) {
        const ext = url.split('.').pop().toLowerCase();
        const types = {
            'mp4': 'video/mp4',
            'webm': 'video/webm',
            'ogg': 'video/ogg',
            'mp3': 'audio/mp3',
            'm3u8': 'application/x-mpegURL',
            'mpd': 'application/dash+xml'
        };
        return types[ext] || 'video/mp4';
    }

    showMessage(message, type = 'success') {
        const div = document.createElement('div');
        div.className = `message ${type}-message`;
        div.textContent = message;
        
        // Remove any existing messages
        document.querySelectorAll('.message').forEach(el => el.remove());
        
        // Add new message
        this.scheduleListElement.prepend(div);
        
        // Auto-remove after 5 seconds
        setTimeout(() => {
            if (div.parentNode) {
                div.remove();
            }
        }, 5000);
    }

    showError(message) {
        this.showMessage(message, 'error');
    }

    initializeCustomControls() {
        // Get control elements
        const playPauseBtn = document.getElementById('playPauseBtn');
        const rewindBtn = document.getElementById('rewindBtn');
        const forwardBtn = document.getElementById('forwardBtn');
        const fullscreenBtn = document.getElementById('fullscreenBtn');
        const currentTimeEl = document.getElementById('currentTime');
        const durationEl = document.getElementById('duration');
        const videoContainer = document.getElementById('videoContainer');
        
        // Play/Pause button
        playPauseBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (this.player.paused()) {
                this.player.play();
                playPauseBtn.innerHTML = '<i class="fas fa-pause"></i>';
                playPauseBtn.setAttribute('title', 'Pause');
            } else {
                this.player.pause();
                playPauseBtn.innerHTML = '<i class="fas fa-play"></i>';
                playPauseBtn.setAttribute('title', 'Play');
            }
        });

        // Rewind 10 seconds
        rewindBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.player.currentTime(Math.max(0, this.player.currentTime() - 10));
        });

        // Forward 10 seconds
        forwardBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.player.currentTime(Math.min(this.player.duration(), this.player.currentTime() + 10));
        });

        // Toggle fullscreen
        const toggleFullscreen = () => {
            if (document.fullscreenElement) {
                if (document.exitFullscreen) {
                    document.exitFullscreen();
                } else if (document.webkitExitFullscreen) { /* Safari */
                    document.webkitExitFullscreen();
                } else if (document.msExitFullscreen) { /* IE11 */
                    document.msExitFullscreen();
                }
                fullscreenBtn.innerHTML = '<i class="fas fa-expand"></i>';
                fullscreenBtn.setAttribute('title', 'Fullscreen');
            } else {
                if (videoContainer.requestFullscreen) {
                    videoContainer.requestFullscreen();
                } else if (videoContainer.webkitRequestFullscreen) { /* Safari */
                    videoContainer.webkitRequestFullscreen();
                } else if (videoContainer.msRequestFullscreen) { /* IE11 */
                    videoContainer.msRequestFullscreen();
                }
                fullscreenBtn.innerHTML = '<i class="fas fa-compress"></i>';
                fullscreenBtn.setAttribute('title', 'Exit Fullscreen');
            }
        };

        fullscreenBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            toggleFullscreen();
        });

        // Handle fullscreen change events
        const fullscreenChange = () => {
            if (document.fullscreenElement) {
                fullscreenBtn.innerHTML = '<i class="fas fa-compress"></i>';
                fullscreenBtn.setAttribute('title', 'Exit Fullscreen');
            } else {
                fullscreenBtn.innerHTML = '<i class="fas fa-expand"></i>';
                fullscreenBtn.setAttribute('title', 'Fullscreen');
            }
        };

        document.addEventListener('fullscreenchange', fullscreenChange);
        document.addEventListener('webkitfullscreenchange', fullscreenChange);
        document.addEventListener('mozfullscreenchange', fullscreenChange);
        document.addEventListener('MSFullscreenChange', fullscreenChange);

        // Make controls clickable in fullscreen
        const controls = document.querySelector('.custom-controls');
        if (controls) {
            controls.addEventListener('click', (e) => {
                e.stopPropagation();
            });
        }

        // Update time display
        this.player.on('timeupdate', () => {
            const currentTime = this.formatTime(this.player.currentTime());
            const duration = this.formatTime(this.player.duration());
            currentTimeEl.textContent = currentTime;
            durationEl.textContent = duration;

            // Update play/pause button
            playPauseBtn.innerHTML = this.player.paused() ? 
                '<i class="fas fa-play"></i>' : 
                '<i class="fas fa-pause"></i>';
        });

        // Update duration when it's available
        this.player.on('loadedmetadata', () => {
            const duration = this.formatTime(this.player.duration());
            durationEl.textContent = duration;
        });

        // Handle keyboard shortcuts
        document.addEventListener('keydown', (e) => {
            // Space to play/pause
            if (e.code === 'Space' && document.activeElement.tagName !== 'BUTTON') {
                e.preventDefault();
                playPauseBtn.click();
            }
            // Left arrow to rewind 5s
            else if (e.code === 'ArrowLeft') {
                e.preventDefault();
                this.player.currentTime(Math.max(0, this.player.currentTime() - 5));
            }
            // Right arrow to forward 5s
            else if (e.code === 'ArrowRight') {
                e.preventDefault();
                this.player.currentTime(Math.min(this.player.duration(), this.player.currentTime() + 5));
            }
            // F key for fullscreen
            else if (e.code === 'KeyF') {
                e.preventDefault();
                fullscreenBtn.click();
            }
        });
    }

    formatTime(seconds) {
        const minutes = Math.floor(seconds / 60);
        seconds = Math.floor(seconds % 60);
        return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
    }

    saveScheduleToStorage() {
        try {
            localStorage.setItem('disneyLiveSchedule', JSON.stringify({
                schedule: this.schedule,
                lastUpdated: new Date().toISOString()
            }));
        } catch (e) {
            console.error('Ошибка сохранения:', e);
        }
    }

    loadScheduleFromStorage() {
        try {
            const data = localStorage.getItem('disneyLiveSchedule');
            if (data) {
                const { schedule } = JSON.parse(data);
                if (Array.isArray(schedule) && schedule.length > 0) {
                    this.schedule = schedule;
                    return true;
                }
            }
        } catch (e) {
            console.error('Ошибка загрузки:', e);
        }
        return false;
    }
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    window.disneyPlayer = new DisneyLivePlayer();
});
