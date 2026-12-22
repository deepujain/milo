# Milo on your phone

Phone access is off by default. The optional gateway uses a dedicated private HTTPS address. You need a private VPN or equivalent access control, a trusted TLS certificate, and a reverse proxy on the same computer as Milo. Use a dedicated hostname. Other apps on that origin could control the paired session.

1. Start Milo as usual. Keep the dashboard on loopback.
2. Configure your private HTTPS proxy to forward the entire dedicated origin to `http://127.0.0.1:4318`, preserving the browser's Host and Origin headers. Only your devices should have access. Never forward port 4317 or expose either service publicly.
3. On the same computer, run this in a second terminal. Substitute the exact HTTPS origin without a path or trailing slash.

   ```sh
   MILO_MOBILE_ORIGIN=https://your-mac.example.ts.net npm run mobile
   ```

4. On the phone, visit that HTTPS address and paste the terminal's private pairing code. For a standalone app, choose **Add to Home Screen** and pair inside the app. Pairing a second browser signs out the first. Sessions expire after 12 hours.

Keep the pairing code private. The code works until you stop the gateway. Avoid logging request headers at the proxy. **Sign out** revokes the phone session. Stop the gateway with Ctrl+C to invalidate the code and all access. Disable the proxy route when done. For custom ports, set `PORT` to Milo's port and `MILO_MOBILE_PORT` to the gateway's port.

## What the phone can do

- See active agent counts, open PR status, repository names, PR numbers and recent merges. Private repository names are visible. PR text, credentials, paths and logs stay on the computer.
- **Pause agents** turns on Monitor Only and stops local work. GitHub monitoring continues.
- **Repairs only** exits Monitor Only, enables Shepherd and repairs, and disables new PRs and RSI. Project settings still apply. Remote workers are unaffected.
- **Enable merge alerts** requests notification permission on supported browsers. Notifications include repository names and PR numbers, which may appear on your lock screen. The first refresh sets a baseline. Milo checks for new merges every 30 seconds while the page can run. A sleeping or closed app cannot receive live alerts. On iOS, use the Home Screen app.

The gateway sends only two fixed automation changes and reads a small status summary. It does not proxy arbitrary dashboard requests.
