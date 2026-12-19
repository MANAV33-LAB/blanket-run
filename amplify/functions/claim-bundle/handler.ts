import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, UpdateCommand, GetCommand } from '@aws-sdk/lib-dynamodb';
import type { Schema } from '../../data/resource';

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}));

export const handler: Schema['claimBundle']['functionHandler'] = async (event) => {
  const { bundleId, who } = event.arguments;
  const tableName = process.env.BUNDLE_TABLE_NAME;
  if (!tableName) {
    return { ok: false, message: 'Server misconfigured: missing BUNDLE_TABLE_NAME' };
  }

  try {
    await ddb.send(
      new UpdateCommand({
        TableName: tableName,
        Key: { id: bundleId },
        UpdateExpression:
          'SET #status = :claimed, claimedBy = :who, claimedAt = :now, version = if_not_exists(version, :zero) + :one',
        ConditionExpression: '#status = :available',
        ExpressionAttributeNames: {
          '#status': 'status',
        },
        ExpressionAttributeValues: {
          ':available': 'AVAILABLE',
          ':claimed': 'CLAIMED',
          ':who': who,
          ':now': new Date().toISOString(),
          ':zero': 0,
          ':one': 1,
        },
      })
    );

    return { ok: true, message: `${who} SUCCESS: Atomically claimed bundle.` };
  } catch (err: any) {
    if (err?.name === 'ConditionalCheckFailedException') {
      const existing = await ddb.send(new GetCommand({ TableName: tableName, Key: { id: bundleId } }));
      const owner = existing.Item?.claimedBy ?? 'another volunteer';
      return {
        ok: false,
        message: `${who} BLOCKED by DynamoDB ConditionExpression: already claimed by ${owner}.`,
      };
    }
    return { ok: false, message: `${who} ERROR: ${err?.message ?? 'Unknown error'}` };
  }
};