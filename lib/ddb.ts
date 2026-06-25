import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { DDB_ENDPOINT, REGION } from "./config";

// DynamoDB Local accepts any non-empty credentials; real AWS uses the
// environment/role chain. Never ship DDB_ENDPOINT to production.
export const ddbBase = new DynamoDBClient({
  region: REGION,
  ...(DDB_ENDPOINT && {
    endpoint: DDB_ENDPOINT,
    credentials: { accessKeyId: "local", secretAccessKey: "local" },
  }),
  maxAttempts: 2, // hot path: fail fast, fail open
});

export const ddb = DynamoDBDocumentClient.from(ddbBase, {
  marshallOptions: { removeUndefinedValues: true },
});
