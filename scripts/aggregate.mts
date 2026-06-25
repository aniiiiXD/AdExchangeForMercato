// Dev aggregator: the local stand-in for the DynamoDB-Streams → Lambda consumer.
// Scans the events table, folds into per-campaign-per-minute rollups, writes
// them. Production runs lib/aggregate's rollup() incrementally off the stream;
// this scans because DynamoDB Local has no Lambda triggers.
//
//   npm run db:aggregate

import { aggregateOnce } from "../lib/aggregate";

const { events, rollups } = await aggregateOnce();
console.log(`aggregated ${events} events → ${rollups} rollup rows (campaign × minute)`);
