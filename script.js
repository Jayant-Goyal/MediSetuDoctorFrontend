// --- Theme Manager ---
const Theme = {
    init() {
        // Check localStorage or System preference
        if (localStorage.getItem('theme') === 'dark' || (!('theme' in localStorage) && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
            document.documentElement.classList.add('dark');
        } else {
            document.documentElement.classList.remove('dark');
        }
    },
    toggle() {
        if (document.documentElement.classList.contains('dark')) {
            document.documentElement.classList.remove('dark');
            localStorage.setItem('theme', 'light');
        } else {
            document.documentElement.classList.add('dark');
            localStorage.setItem('theme', 'dark');
        }
    }
};

// --- Security Utils & Helpers ---
const Utils = {
    escapeHtml(str) {
        if (!str) return '';
        return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    },
    generateId: () => crypto.randomUUID().substring(0, 8),
    getPatientId(phone) {
        const map = Store.get('medisetu_patient_map') || {};
        if (!map[phone]) {
            map[phone] = Utils.generateId();
            Store.set('medisetu_patient_map', map);
        }
        return map[phone];
    },
    formatDate(dateStr) {
            const d = new Date(dateStr);
            return isNaN(d.getTime()) ? dateStr : d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    },
    // FIX: Proper local date string handling to fix timezone bug
    getLocalDateString() {
        const d = new Date();
        const offset = d.getTimezoneOffset() * 60000; // offset in milliseconds
        return new Date(d.getTime() - offset).toISOString().split('T')[0];
    }
};

// --- Store Service ---
const Store = {
    keys: { DOCTOR: 'medisetu_doctor', APPOINTMENTS: 'medisetu_appointments_v3', HISTORY: 'medisetu_history_v2', PATIENT_MAP: 'medisetu_patient_map' },
    get(key) { 
        try { 
            const data = localStorage.getItem(key);
            return data ? JSON.parse(data) : null; 
        } catch(e){ return null; } 
    },
    set(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch(e){ alert('Storage Full!'); } },
    remove(key) { localStorage.removeItem(key); }
};

// --- Toast Service ---
const Toast = {
    show(title, message, type = 'info') {
        const toast = document.getElementById('toast');
        const titleEl = document.getElementById('toast-title');
        const msgEl = document.getElementById('toast-message');
        const iconEl = document.getElementById('toast-icon');
        const container = toast.querySelector('div');

        titleEl.textContent = title;
        msgEl.textContent = message;
        
        // Dark mode aware colors
        const configs = {
            info: { border: 'border-blue-500', icon: 'text-blue-500 fa-info-circle' },
            success: { border: 'border-emerald-500', icon: 'text-emerald-500 fa-check-circle' },
            error: { border: 'border-red-500', icon: 'text-red-500 fa-exclamation-circle' }
        };
        const cfg = configs[type] || configs.info;
        
        container.className = `bg-white dark:bg-slate-800 border-l-4 shadow-xl rounded-lg p-4 flex items-center gap-3 min-w-[300px] pointer-events-auto transition-colors ${cfg.border}`;
        iconEl.className = `fas text-xl ${cfg.icon}`;
        toast.classList.remove('translate-x-full', 'opacity-0');
        if (this.timeout) clearTimeout(this.timeout);
        this.timeout = setTimeout(() => toast.classList.add('translate-x-full', 'opacity-0'), 3500);
    }
};

// --- Authentication ---
const auth = {
    login(id) {
        if (!id.trim()) return false;
        Store.set(Store.keys.DOCTOR, Utils.escapeHtml(id));
        return true;
    },
    logout() {
        Store.remove(Store.keys.DOCTOR);
        router.navigate('login');
    },
    getCurrentUser() { return Store.get(Store.keys.DOCTOR); },
    checkAuth() {
        if (!this.getCurrentUser()) { router.navigate('login'); return false; }
        return true;
    }
};

// --- Router ---
const router = {
    init() {
        Theme.init(); // Initialize Theme
        
        // FIX: Use local date helper instead of UTC .toISOString()
        const today = Utils.getLocalDateString();
        const filterDateEl = document.getElementById('filter-date');
        const bookDateEl = document.getElementById('book-date');
        
        // Initialize dates
        if(!filterDateEl.value) filterDateEl.value = today;
        if(!bookDateEl.value) {
            bookDateEl.value = today;
            bookDateEl.min = today; // FIX: Block accidental past bookings
        }
        
        const user = auth.getCurrentUser();
        if (user) this.navigate('appointments');
        else this.navigate('login');
    },

    navigateToPatient(appointmentId) {
        const appointments = Store.get(Store.keys.APPOINTMENTS) || [];
        const patient = appointments.find(apt => apt.id === appointmentId);
        if (patient) this.navigate('patient', patient);
        else Toast.show('Error', 'Patient record unavailable.', 'error');
    },

    navigate(screenId, params = null) {
        document.querySelectorAll('section[id^="view-"]').forEach(el => el.classList.add('hidden'));
        const target = document.getElementById(`view-${screenId}`);
        if (target) target.classList.remove('hidden');

        if (screenId === 'appointments') {
            if (!auth.checkAuth()) return;
            document.getElementById('display-doctor-id').textContent = auth.getCurrentUser();
            appLogic.loadAppointments();
        }

        if (screenId === 'patient' && params) {
            if (!auth.checkAuth()) return;
            appLogic.loadPatientProfile(params);
        }
    }
};

// --- Main App Logic ---
const appLogic = {
    currentPatient: null, // Track currently viewed patient for edits

    // QoL: Quick Status Change from List
    updateStatus(id, newStatus) {
        let appointments = Store.get(Store.keys.APPOINTMENTS) || [];
        const index = appointments.findIndex(a => a.id === id);
        if(index > -1) {
            appointments[index].status = newStatus;
            Store.set(Store.keys.APPOINTMENTS, appointments);
            Toast.show('Status Updated', `Patient marked as ${newStatus}`, 'success');
            this.loadAppointments();
        }
    },

    // QoL: Date Navigation Arrows
    shiftDate(days) {
        const dateInput = document.getElementById('filter-date');
        const current = new Date(dateInput.value);
        current.setDate(current.getDate() + days);
        
        // Handle local date string conversion safely
        const offset = current.getTimezoneOffset() * 60000;
        dateInput.value = new Date(current.getTime() - offset).toISOString().split('T')[0];
        
        this.loadAppointments();
    },

    cancelAppointment(id) {
        if(!confirm('Cancel this appointment?')) return;
        this.updateStatus(id, 'Cancelled');
    },

    loadAppointments() {
        const listEl = document.getElementById('appointments-list');
        const loadingEl = document.getElementById('loading-state');
        const emptyEl = document.getElementById('empty-state');
        const errorEl = document.getElementById('error-state');
        const searchVal = document.getElementById('search-input').value.toLowerCase().trim();
        const filterVal = document.getElementById('filter-status').value;
        const filterDate = document.getElementById('filter-date').value;

        listEl.innerHTML = '';
        loadingEl.classList.remove('hidden');
        emptyEl.classList.add('hidden');
        errorEl.classList.add('hidden');

        // Simulate slight network delay
        setTimeout(() => {
            loadingEl.classList.add('hidden');
            
            try {
                const allApts = Store.get(Store.keys.APPOINTMENTS) || [];
                
                // QoL: Update Stats
                const dailyApts = allApts.filter(a => a.date === filterDate && a.status !== 'Cancelled');
                document.getElementById('stat-total').textContent = dailyApts.length;
                document.getElementById('stat-pending').textContent = dailyApts.filter(a => a.status === 'Scheduled' || a.status === 'checked-in').length;
                document.getElementById('stat-done').textContent = dailyApts.filter(a => a.status === 'Completed').length;

                const filtered = allApts.filter(apt => {
                    const isDateMatch = apt.date === filterDate; 
                    const matchesSearch = (apt.name.toLowerCase().includes(searchVal) || apt.phone.includes(searchVal));
                    const matchesStatus = filterVal === 'all' ? true : apt.status.toLowerCase() === filterVal.toLowerCase();
                    return isDateMatch && matchesSearch && matchesStatus;
                });

                if (filtered.length === 0) {
                    emptyEl.classList.remove('hidden');
                    return;
                }

                filtered.forEach(apt => {
                    const card = document.createElement('div');
                    // Dark mode adjustments for cards: bg-white -> dark:bg-slate-800
                    let statusClasses = 'bg-gray-50 text-gray-600 border-gray-200 dark:bg-gray-800/50 dark:text-gray-300 dark:border-gray-700';
                    if (apt.status === 'Scheduled') statusClasses = 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-300 dark:border-blue-800';
                    if (apt.status === 'checked-in') statusClasses = 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800';
                    if (apt.status === 'Completed') statusClasses = 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800';
                    if (apt.status === 'Cancelled') statusClasses = 'bg-red-50 text-red-700 border-red-200 line-through opacity-75 dark:bg-red-900/30 dark:text-red-300 dark:border-red-800';

                    card.className = 'bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm hover:shadow-md transition-all duration-200 flex flex-col sm:flex-row gap-4 sm:items-center justify-between group';
                    
                    card.innerHTML = `
                        <div class="flex items-center gap-4">
                            <div class="w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300 flex items-center justify-center font-bold text-lg border border-slate-200 dark:border-slate-600 flex-shrink-0 group-hover:bg-indigo-50 dark:group-hover:bg-indigo-900/50 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                                ${Utils.escapeHtml(apt.name.charAt(0))}
                            </div>
                            <div class="min-w-0">
                                <h4 class="font-bold text-slate-800 dark:text-white text-base truncate">${Utils.escapeHtml(apt.name)}</h4>
                                <p class="text-xs text-slate-500 dark:text-slate-400 truncate font-medium">${Utils.escapeHtml(apt.age)} yrs • ${Utils.escapeHtml(apt.gender)}</p>
                                <div class="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                                    <div class="flex items-center gap-1">
                                        <i class="far fa-clock text-indigo-400"></i> <span class="font-mono font-medium text-slate-700 dark:text-slate-300">${Utils.escapeHtml(apt.time)}</span>
                                    </div>
                                    <div class="flex items-center gap-1 font-mono hidden sm:flex">
                                        <i class="fas fa-phone text-slate-400"></i> ${Utils.escapeHtml(apt.phone)}
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div class="flex flex-row sm:flex-col items-center sm:items-end justify-between gap-3 border-t sm:border-0 pt-3 sm:pt-0 border-slate-100 dark:border-slate-700 w-full sm:w-auto mt-2 sm:mt-0">
                            <span class="px-2.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide border ${statusClasses}">
                                ${Utils.escapeHtml(apt.status)}
                            </span>
                            
                            <div class="flex gap-2">
                                ${apt.status === 'Scheduled' ? `
                                    <button onclick="appLogic.updateStatus('${apt.id}', 'checked-in')" class="bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors dark:bg-amber-900/20 dark:border-amber-800 dark:text-amber-400 dark:hover:bg-amber-900/40" title="Check In to Waiting Room">
                                        <i class="fas fa-user-check mr-1"></i> Check In
                                    </button>
                                    <button onclick="appLogic.cancelAppointment('${apt.id}')" class="bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors dark:bg-red-900/20 dark:border-red-800 dark:text-red-400 dark:hover:bg-red-900/40" title="Cancel Appointment">
                                        <i class="fas fa-ban mr-1"></i> Cancel
                                    </button>
                                ` : ''}

                                ${(apt.status === 'Scheduled' || apt.status === 'checked-in') ? `
                                    <button onclick="appLogic.updateStatus('${apt.id}', 'Completed')" class="bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors dark:bg-emerald-900/20 dark:border-emerald-800 dark:text-emerald-400 dark:hover:bg-emerald-900/40" title="Mark Completed">
                                        <i class="fas fa-check mr-1"></i> Done
                                    </button>
                                ` : ''}
                                
                                <button onclick="router.navigateToPatient('${apt.id}')" class="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 px-4 py-1.5 rounded-lg text-xs font-bold transition-colors shadow-sm flex items-center gap-2 border border-indigo-100 dark:bg-indigo-900/20 dark:text-indigo-300 dark:border-indigo-800 dark:hover:bg-indigo-900/40">
                                    Open Profile
                                </button>
                            </div>
                        </div>
                    `;
                    listEl.appendChild(card);
                });
            } catch (err) {
                console.error(err);
                errorEl.classList.remove('hidden');
            }
        }, 300); 
    },

    // QoL: Smart Slot Blocking
    updateAvailableSlots() {
        const dateInput = document.getElementById('book-date');
        const timeSelect = document.getElementById('book-time-select');
        const selectedDate = dateInput.value;
        if(!selectedDate) return;

        const appointments = Store.get(Store.keys.APPOINTMENTS) || [];
        const bookedTimes = appointments
            .filter(a => a.date === selectedDate && a.status !== 'Cancelled')
            .map(a => a.time);

        Array.from(timeSelect.options).forEach(opt => {
            if (opt.value === "") return; // Skip placeholder
            if (bookedTimes.includes(opt.value)) {
                opt.disabled = true;
                opt.textContent = `${opt.value} (Booked)`;
                opt.classList.add('text-red-400');
            } else {
                opt.disabled = false;
                opt.textContent = opt.value;
                opt.classList.remove('text-red-400');
            }
        });
    },

    bookAppointment(formData) {
        let appointments = Store.get(Store.keys.APPOINTMENTS) || [];
        
        // 1. Phone Validation
        const rawPhone = formData.get('phone').replace(/\D/g, '');
        if (rawPhone.length !== 10) { Toast.show('Invalid', 'Check mobile number.', 'error'); return false; }

        // 2. Conflict Check (Requirement Strict Enforcement)
        const reqDate = formData.get('date');
        const reqTime = formData.get('time');
        const conflict = appointments.find(a => a.date === reqDate && a.time === reqTime && a.status !== 'Cancelled');
        
        if (conflict) {
            Toast.show('Error', 'This slot is already booked.', 'error');
            return false;
        }

        const formattedPhone = `+91 ${rawPhone.substring(0,5)} ${rawPhone.substring(5)}`;
        const pId = Utils.getPatientId(formattedPhone);

        const newApt = {
            id: Utils.generateId(),
            patientId: pId,
            name: formData.get('name'),
            phone: formattedPhone,
            age: formData.get('age'),
            gender: formData.get('gender'),
            date: reqDate,
            time: reqTime,
            reason: formData.get('reason'),
            status: 'Scheduled',
            createdAt: new Date().toISOString()
        };

        appointments.push(newApt);
        appointments.sort((a, b) => a.time.localeCompare(b.time));
        Store.set(Store.keys.APPOINTMENTS, appointments);
        return true;
    },

    loadPatientProfile(data) {
        this.currentPatient = data; // Store reference

        // Reset Edit Mode UI
        document.getElementById('view-mode-details').classList.remove('hidden');
        document.getElementById('edit-mode-details').classList.add('hidden');
        document.getElementById('btn-edit-patient').innerHTML = '<i class="fas fa-pen"></i>';

        document.getElementById('p-name').textContent = data.name;
        document.getElementById('p-age').textContent = data.age;
        document.getElementById('p-gender').textContent = data.gender;
        const phoneEl = document.getElementById('p-phone');
        phoneEl.innerHTML = `<a href="tel:${data.phone.replace(/\s/g, '')}" class="hover:text-indigo-600 border-b border-dashed border-slate-300 dark:border-slate-600">${Utils.escapeHtml(data.phone)}</a>`;
        
        document.getElementById('p-avatar').textContent = data.name.charAt(0);
        
        const statusEl = document.getElementById('p-status');
        statusEl.textContent = data.status;
        document.getElementById('patient-header-id').textContent = `PID: #${data.patientId}`;

        this.renderHistory(data.patientId);

        // Setup Print Button Logic
        const printBtn = document.getElementById('btn-print-rx');
        // Only show print button if the current appointment is Completed
        if(data.status === 'Completed') {
            printBtn.classList.remove('hidden');
            printBtn.onclick = () => {
                    // Find the latest history entry for this appointment
                    const history = Store.get(Store.keys.HISTORY) || [];
                    const entry = history.find(h => h.appointmentId === data.id);
                    if(entry) this.printPrescription(data, entry);
                    else Toast.show('No Data', 'No clinical notes found to print.', 'error');
            };
        } else {
            printBtn.classList.add('hidden');
        }

        const form = document.getElementById('clinical-form');
        const newForm = form.cloneNode(true);
        form.parentNode.replaceChild(newForm, form);
        newForm.onsubmit = (e) => {
            e.preventDefault();
            this.savePatientInfo(data.patientId, data.id, data);
        };
    },

    // Feature: Toggle Edit Mode
    toggleEditMode() {
        const view = document.getElementById('view-mode-details');
        const edit = document.getElementById('edit-mode-details');
        const btn = document.getElementById('btn-edit-patient');

        if (view.classList.contains('hidden')) {
            // Cancel Edit
            view.classList.remove('hidden');
            edit.classList.add('hidden');
            btn.innerHTML = '<i class="fas fa-pen"></i>';
        } else {
            // Start Edit
            // Pre-fill
            document.getElementById('edit-name').value = this.currentPatient.name;
            document.getElementById('edit-age').value = this.currentPatient.age;
            document.getElementById('edit-gender').value = this.currentPatient.gender;

            view.classList.add('hidden');
            edit.classList.remove('hidden');
            btn.innerHTML = '<i class="fas fa-times"></i>'; // Cancel icon
        }
    },

    // Feature: Save Edit
    savePatientDetails() {
        const newName = document.getElementById('edit-name').value;
        const newAge = document.getElementById('edit-age').value;
        const newGender = document.getElementById('edit-gender').value;

        if (!newName || !newAge) {
            Toast.show('Error', 'Name and Age are required.', 'error');
            return;
        }

        // Update in Store
        let appointments = Store.get(Store.keys.APPOINTMENTS) || [];
        const idx = appointments.findIndex(a => a.id === this.currentPatient.id);
        if (idx > -1) {
            appointments[idx].name = newName;
            appointments[idx].age = newAge;
            appointments[idx].gender = newGender;
            Store.set(Store.keys.APPOINTMENTS, appointments);

            // Update current reference and UI
            this.currentPatient.name = newName;
            this.currentPatient.age = newAge;
            this.currentPatient.gender = newGender;
            
            Toast.show('Success', 'Patient details updated.', 'success');
            this.loadPatientProfile(this.currentPatient);
        }
    },

    // QoL: Print Functionality
    printPrescription(patient, noteEntry) {
        document.getElementById('print-dr-name').textContent = auth.getCurrentUser();
        document.getElementById('print-p-name').textContent = patient.name;
        document.getElementById('print-p-details').textContent = `${patient.age} Y / ${patient.gender}`;
        document.getElementById('print-date').textContent = Utils.formatDate(patient.date);
        document.getElementById('print-id').textContent = patient.patientId;
        
        document.getElementById('print-bp').textContent = noteEntry.vitals.bp || '--';
        document.getElementById('print-pulse').textContent = noteEntry.vitals.pulse || '--';
        document.getElementById('print-temp').textContent = noteEntry.vitals.temp || '--';
        
        let notesHtml = `<div class="mb-4"><span class="font-bold">Diagnosis:</span> ${noteEntry.complaint}</div>`;
        if(noteEntry.notes) notesHtml += `<div>${noteEntry.notes}</div>`;
        
        document.getElementById('print-notes').innerHTML = notesHtml;

        window.print();
    },

    savePatientInfo(patientId, appointmentId, patientData) {
        const complaint = document.getElementById('note-complaint').value;
        const details = document.getElementById('note-details').value;

        // Requirement: Validation implied by "Save Info" logic
        if(!complaint && !details) { Toast.show('Empty', 'Enter at least a complaint or note.', 'error'); return; }

        const entry = {
            id: Utils.generateId(),
            patientId: patientId,
            appointmentId: appointmentId,
            timestamp: new Date().toLocaleString(),
            complaint: Utils.escapeHtml(complaint),
            vitals: {
                bp: Utils.escapeHtml(document.getElementById('note-bp').value),
                pulse: Utils.escapeHtml(document.getElementById('note-pulse').value),
                temp: Utils.escapeHtml(document.getElementById('note-temp').value)
            },
            notes: Utils.escapeHtml(details)
        };

        let history = Store.get(Store.keys.HISTORY) || [];
        history.unshift(entry);
        Store.set(Store.keys.HISTORY, history);

        let appointments = Store.get(Store.keys.APPOINTMENTS) || [];
        const aptIndex = appointments.findIndex(a => a.id === appointmentId);
        if(aptIndex > -1) {
            appointments[aptIndex].status = 'Completed';
            Store.set(Store.keys.APPOINTMENTS, appointments);
        }

        Toast.show('Success', 'Patient info saved successfully.', 'success');
        document.getElementById('clinical-form').reset();
        this.loadPatientProfile({...patientData, status: 'Completed'}); // Reload to show print button
    },

    renderHistory(patientId) {
        const historyList = document.getElementById('history-list');
        const emptyMsg = document.getElementById('history-empty');
        const allHistory = Store.get(Store.keys.HISTORY) || [];
        const patientHistory = allHistory.filter(h => h.patientId === patientId);

        historyList.innerHTML = '';
        if (patientHistory.length === 0) { emptyMsg.classList.remove('hidden'); return; }
        emptyMsg.classList.add('hidden');

        patientHistory.forEach(h => {
            const item = document.createElement('div');
            item.className = 'bg-white dark:bg-slate-800 p-4 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm fade-in relative overflow-hidden transition-colors';
            item.innerHTML = `
                <div class="absolute left-0 top-0 bottom-0 w-1 bg-indigo-500"></div>
                <div class="flex justify-between items-start mb-2 pl-2">
                    <span class="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">${h.timestamp}</span>
                </div>
                <div class="mb-3 pl-2">
                    <p class="font-bold text-slate-800 dark:text-slate-200 text-sm"><span class="text-indigo-600 dark:text-indigo-400">Complaint:</span> ${h.complaint || 'N/A'}</p>
                </div>
                <div class="flex gap-2 mb-3 pl-2 flex-wrap">
                    <div class="bg-slate-50 dark:bg-slate-700/50 px-2 py-1 rounded border border-slate-100 dark:border-slate-600 text-[10px]"><span class="font-bold text-slate-500 dark:text-slate-400">BP:</span> <span class="dark:text-slate-300">${h.vitals.bp || '--'}</span></div>
                    <div class="bg-slate-50 dark:bg-slate-700/50 px-2 py-1 rounded border border-slate-100 dark:border-slate-600 text-[10px]"><span class="font-bold text-slate-500 dark:text-slate-400">Pulse:</span> <span class="dark:text-slate-300">${h.vitals.pulse || '--'}</span></div>
                    <div class="bg-slate-50 dark:bg-slate-700/50 px-2 py-1 rounded border border-slate-100 dark:border-slate-600 text-[10px]"><span class="font-bold text-slate-500 dark:text-slate-400">Temp:</span> <span class="dark:text-slate-300">${h.vitals.temp || '--'}</span></div>
                </div>
                ${h.notes ? `<p class="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-700/30 p-2 rounded ml-2 border border-slate-100 dark:border-slate-700/50 whitespace-pre-wrap">${h.notes}</p>` : ''}
            `;
            historyList.appendChild(item);
        });
    }
};

// --- Event Listeners ---
document.getElementById('login-form').addEventListener('submit', (e) => {
    e.preventDefault();
    if (auth.login(document.getElementById('login-id').value)) router.navigate('appointments');
    else document.getElementById('login-error').classList.remove('hidden');
});

let searchTimeout;
const handleSearch = () => { clearTimeout(searchTimeout); searchTimeout = setTimeout(appLogic.loadAppointments, 300); };
document.getElementById('search-input').addEventListener('input', handleSearch);
document.getElementById('filter-status').addEventListener('change', appLogic.loadAppointments);
document.getElementById('filter-date').addEventListener('change', appLogic.loadAppointments);

// QoL: Slot Blocking Listener
document.getElementById('book-date').addEventListener('change', appLogic.updateAvailableSlots);

document.getElementById('book-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const selectedDate = formData.get('date');
    if(appLogic.bookAppointment(formData)) {
        Toast.show('Success', 'Appointment booked.', 'success');
        e.target.reset();
        document.getElementById('book-date').value = selectedDate; 
        router.navigate('appointments');
    }
});

// Tab Synchronization Listener
window.addEventListener('storage', (e) => {
    if (e.key === Store.keys.APPOINTMENTS || e.key === Store.keys.HISTORY) {
        // Refresh if on appointments screen
        const aptScreen = document.getElementById('view-appointments');
        if (!aptScreen.classList.contains('hidden')) {
            appLogic.loadAppointments();
        }
    }
});

window.addEventListener('DOMContentLoaded', () => { router.init(); });
