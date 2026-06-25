// Provisions the three mercatoAds tables. Idempotent; --reset drops first.
// Works against DynamoDB Local (default) and real AWS (--aws or unset DDB_ENDPOINT).
//
//   npm run db:create          # local
//   npm run db:create -- --reset
//   DDB_ENDPOINT= npx tsx scripts/create-tables.ts --aws   # real AWS

import {
  CreateTableCommand,
  DeleteTableCommand,
  DescribeTableCommand,
  ResourceNotFoundException,
  UpdateTimeToLiveCommand,
  waitUntilTableExists,
  waitUntilTableNotExists,
  type CreateTableCommandInput,
} from "@aws-sdk/client-dynamodb";
import { ddbBase as client } from "../lib/ddb";
import { TABLES } from "../lib/config";

const RESET = process.argv.includes("--reset");

const tableSpecs: CreateTableCommandInput[] = [
  {
    TableName: TABLES.exchange,
    BillingMode: "PAY_PER_REQUEST",
    AttributeDefinitions: [
      { AttributeName: "PK", AttributeType: "S" },
      { AttributeName: "SK", AttributeType: "S" },
      { AttributeName: "GSI1PK", AttributeType: "S" },
      { AttributeName: "GSI1SK", AttributeType: "S" },
    ],
    KeySchema: [
      { AttributeName: "PK", KeyType: "HASH" },
      { AttributeName: "SK", KeyType: "RANGE" },
    ],
    GlobalSecondaryIndexes: [
      {
        IndexName: "GSI1", // sparse: only ACTIVE targeting items carry GSI1 keys
        KeySchema: [
          { AttributeName: "GSI1PK", KeyType: "HASH" },
          { AttributeName: "GSI1SK", KeyType: "RANGE" },
        ],
        Projection: { ProjectionType: "ALL" },
      },
    ],
    StreamSpecification: {
      StreamEnabled: true,
      StreamViewType: "NEW_AND_OLD_IMAGES", // sweeper needs OLD_IMAGE of expired leases
    },
  },
  {
    TableName: TABLES.events,
    BillingMode: "PAY_PER_REQUEST",
    AttributeDefinitions: [
      { AttributeName: "PK", AttributeType: "S" },
      { AttributeName: "SK", AttributeType: "S" },
    ],
    KeySchema: [
      { AttributeName: "PK", KeyType: "HASH" },
      { AttributeName: "SK", KeyType: "RANGE" },
    ],
    StreamSpecification: {
      StreamEnabled: true,
      StreamViewType: "NEW_IMAGE",
    },
  },
  {
    TableName: TABLES.rollups,
    BillingMode: "PAY_PER_REQUEST",
    AttributeDefinitions: [
      { AttributeName: "PK", AttributeType: "S" },
      { AttributeName: "SK", AttributeType: "S" },
    ],
    KeySchema: [
      { AttributeName: "PK", KeyType: "HASH" },
      { AttributeName: "SK", KeyType: "RANGE" },
    ],
  },
];

async function exists(name: string): Promise<boolean> {
  try {
    await client.send(new DescribeTableCommand({ TableName: name }));
    return true;
  } catch (e) {
    if (e instanceof ResourceNotFoundException) return false;
    throw e;
  }
}

async function provision(spec: CreateTableCommandInput) {
  const name = spec.TableName!;
  if (await exists(name)) {
    if (!RESET) {
      console.log(`  = ${name} (exists, skipped)`);
      return;
    }
    await client.send(new DeleteTableCommand({ TableName: name }));
    await waitUntilTableNotExists(
      { client, maxWaitTime: 60 },
      { TableName: name }
    );
    console.log(`  - ${name} (dropped)`);
  }

  await client.send(new CreateTableCommand(spec));
  await waitUntilTableExists(
    { client, maxWaitTime: 60 },
    { TableName: name }
  );

  // TTL: enforced on AWS; DynamoDB Local accepts the call but never deletes —
  // lease expiry is therefore exercised for real only in the cloud.
  try {
    await client.send(
      new UpdateTimeToLiveCommand({
        TableName: name,
        TimeToLiveSpecification: { Enabled: true, AttributeName: "ttl" },
      })
    );
    console.log(`  + ${name} (created, ttl on)`);
  } catch {
    console.log(`  + ${name} (created, ttl unsupported here)`);
  }
}

const endpoint = process.env.DDB_ENDPOINT || "(aws default)";
console.log(`provisioning → ${endpoint}\n`);
for (const spec of tableSpecs) await provision(spec);
console.log("\ndone.");
