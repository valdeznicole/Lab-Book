# Soft-depth chart redesign

Restyle only the dashboard's lab availability, weekly lab usage and PC status charts using the supplied instrument-panel reference. Keep ComLab blue surface/text tokens and the existing semantic PC status colors. Apply the same inset bar treatment to calendar usage bars.

- Extract chart rendering into DashboardCharts.tsx. Use the existing data, not decorative/sample numbers: availability progress, actual used hours per lab, and all PC status counts.
- Add soft raised surfaces, inset plotting areas, rounded blue columns, faint grids and a raised ring/center face. Preserve clear text and labels, zero-data states, unique SVG IDs, mobile fit, dark mode and reduced motion. No chart dependency.
- Test status totals/percentages, empty inputs, bar heights/value labels and ID isolation. Run tests/build, review and browser-check light/dark/phone layouts, then publish and verify assets.

The page navigation, booking logic and notification design remain outside this visual change. No new Android APK is requested.

Verified: 223 tests passed; chart checks also verify original status color strokes, proportional hours, zero-data rendering, accessible values and unique SVG definitions. TypeScript/Vite build passed. Review found no blocking issue.

Browser reviewed light/dark charts at 1280, 1536, 1920 and 390px widths without chart/page horizontal overflow. The 3-column layout begins at 110rem so the ring/legend has room; narrower desktop screens use two columns. Calendar mini tracks retain 6px desktop and 4px narrow-screen heights. Reduced-motion styling remains inherited from the existing site rules.
