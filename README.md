Medisetu Doctor Dashboard

Hi there! 👋 This is the Provider Module for the Medisetu ecosystem.

While the Patient App was about simplicity and access, this Doctor Dashboard is about efficiency and workflow. I designed it to function as a "Digital OPD" assistant—helping doctors manage queues, track clinical notes, and generate prescriptions without wrestling with complex software.

🚀 Live Demo

🔗 View the Doctor App: https://medisetudoc.netlify.app/

✨ Key Features (The Workflow)

I designed this app to follow the actual lifecycle of a clinic visit:

1. The Command Center (Dashboard)

Doctors need to know their load at a glance.

Live Stats: The top bar instantly shows Total Appointments vs. Pending vs. Completed.

Smart Search: Doctors can pull up a patient by name or phone number instantly, even from a list of hundreds.

Date Travel: A simple date picker allows the doctor to review yesterday's cases or check tomorrow's schedule.

2. Smart Scheduling System

I built a booking engine that prevents chaos.

Conflict Detection: The app checks existing appointments in real-time. If "10:00 AM" is taken, it visually blocks that slot in the booking form to prevent double-booking.

Status Workflow: Appointments move through a logical flow: Scheduled → Checked In (Waiting Room) → Completed.

3. The Digital Consultation Room

This is where the actual work happens.

Clinical History: When you open a patient's profile, you see a timeline of every past visit and note. Context is everything in medicine.

Rx Printing: I created a custom print layout. Clicking "Print Rx" generates a clean, professional letterhead with the doctor's details, patient vitals, and diagnosis, hiding all the UI buttons and menus.

Vitals Tracking: Dedicated fields for BP, Pulse, and Temperature that get saved to the patient's history.

4. User Experience (DX/UX)

Dark Mode: For doctors working late shifts, the interface toggles to a soothing dark slate theme to reduce eye strain.

Local Persistence: Data is saved to localStorage, meaning the doctor won't lose their appointment list if they accidentally close the tab.


💡 Improvements for Real-World Deployment

If I were deploying this for an actual hospital, here is how I would evolve the architecture:

Backend & Database:
Currently, data lives in the browser (localStorage). I would connect this to a PostgreSQL or MongoDB database so that the receptionist's computer and the doctor's tablet stay in sync in real-time.

Role-Based Access Control (RBAC):
I would add distinct logins for "Receptionist" (who can book/cancel) vs. "Doctor" (who can write clinical notes and view medical history).

Telemedicine Integration:
I would integrate WebRTC to allow a "Join Video Call" button directly within the appointment card for remote consultations.

Pharmacy Integration:
Instead of just printing the Rx, the "Save" action could electronically transmit the prescription to the patient's preferred pharmacy app.
