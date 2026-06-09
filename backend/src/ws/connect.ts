// WebSocket $connect / $disconnect - store/remove connectionId in DynamoDB.
// Bonus feature: enables live price push.

import { docClient, TABLE } from "../services/cache.js";
import { PutCommand, DeleteCommand } from "@aws-sdk/lib-dynamodb";

export const handler = async (event: any) => {
  const connectionId = event.requestContext?.connectionId;
  const routeKey = event.requestContext?.routeKey;
  if (!connectionId) return { statusCode: 400, body: "no connectionId" };

  const pk = `WSCONN#${connectionId}`;
  try {
    if (routeKey === "$connect") {
      const expiresAt = Math.floor(Date.now() / 1000) + 2 * 60 * 60;
      await docClient.send(new PutCommand({ TableName: TABLE, Item: { pk, connectionId, expiresAt } }));
    } else if (routeKey === "$disconnect") {
      await docClient.send(new DeleteCommand({ TableName: TABLE, Key: { pk } }));
    }
    return { statusCode: 200, body: "ok" };
  } catch (err) {
    console.error("[ws] connect error:", err);
    return { statusCode: 500, body: "error" };
  }
};
