# Prompts Used

1. "Build a Ticket QR Code Generator Worker interface: a form for event name, attendee name, email, ticket type and seat that generates a QR code for the ticket, with a list of generated tickets beside it. Clean monochromatic corporate design, consistent 16px/32px padding."
2. "Add the unhappy paths: a friendly empty-state message when no tickets exist, a visual loading indicator assuming a slow 3G connection, and validation that prevents submission and highlights fields when input is missing or malformed (including email format)."
3. "Make every interactive element keyboard accessible with proper labels and ARIA attributes, aiming for a 100% Lighthouse accessibility score."
4. "Sanitize all text inputs against XSS before storing them in state, and log a simulated analytics event to the console on primary actions like generating and deleting a ticket."
5. "Add search across generated tickets, QR PNG download, delete, and localStorage persistence. Keep ESLint at zero warnings and do not hardcode any API keys or personal data."
6. "Document the planned database schema (events, tickets) and API contracts in the README."
