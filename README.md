# StudyNest

StudyNest is a responsive student productivity workspace built with React, TypeScript, and Vite. Track homework and deadlines, plan a weekly timetable, save searchable notes, run focus sessions, and review weekly progress.

## Run locally

```sh
npm install
npm run dev
```

## Checks

```sh
npm run lint
npm run build
```

## Data and privacy

Tasks, notes, lessons, timer sessions, theme, profile name, and timer preference are saved in this browser's local storage. Nothing is sent to a StudyNest server. Use **Settings → Export data** to download a JSON backup. Clearing browser storage removes this local data.

## Deploy

The project is ready for static deployment on Vercel. Import the repository, use `npm run build` as the build command, and set `dist` as the output directory.
