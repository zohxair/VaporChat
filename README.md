# VaporChat

Free web chat: messages, photos, voice notes, voice calls and video calls. Sign in with Google or an email code and pick a username.

- **Site:** plain HTML, CSS and JavaScript on GitHub Pages
- **Accounts, messages and files:** Supabase
- **Calls:** WebRTC, straight between the two browsers

## Setup

1. Create a Supabase project and run `supabase/schema.sql` in the SQL Editor.
2. Turn on Google and Email under Authentication, connect an email sender (SMTP), and put `{{ .Token }}` in the Magic Link and Confirm Signup emails.
3. Put the project URL and publishable key in `config.js`.

With `config.js` empty, the site runs as a demo.

Sea photo: [Unsplash](https://unsplash.com/photos/8jtpJZJcWz4), free to use under the Unsplash License.
