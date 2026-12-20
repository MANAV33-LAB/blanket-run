# Blanket Run

Live dashboard for winter blanket and jacket donation drives. Stops volunteers from double-claiming pickups and reroutes deliveries when a shelter fills up.

**Live app:** https://blanket-run-3drqd4.amplify.app

## Features
- Organizer view: drop-off stock and shelter needs by urgency
- Volunteer view: atomic bundle claiming (Lambda + DynamoDB conditional write), plus a race-condition demo
- Shelter view: mark a shelter full and reroute its bundles to the most urgent open shelter

## Stack
React + Vite, AWS Amplify Gen 2 (hosting and backend), Amazon DynamoDB, AWS Lambda, AWS AppSync

## Run locally
npm install
npx ampx sandbox      # deploys a personal backend
npm run dev

## Next steps
- Block claims on bundles with no open shelter
- Update drop-off stock when a bundle is claimed
