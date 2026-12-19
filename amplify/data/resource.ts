import { type ClientSchema, a, defineData } from '@aws-amplify/backend';
import { claimBundle } from '../functions/claim-bundle/resource';

const schema = a.schema({
  CollectionPoint: a
    .model({
      name: a.string().required(),
      location: a.string().required(),
      blanketsAvailable: a.integer().required(),
      jacketsAvailable: a.integer().required(),
    })
    .authorization((allow) => [allow.publicApiKey()]),

  Shelter: a
    .model({
      name: a.string().required(),
      location: a.string().required(),
      blanketsNeeded: a.integer().required(),
      jacketsNeeded: a.integer().required(),
      urgency: a.enum(['CRITICAL', 'HIGH', 'NORMAL', 'FULL']),
      note: a.string(),
    })
    .authorization((allow) => [allow.publicApiKey()]),

  Bundle: a
    .model({
      title: a.string().required(),
      collectionPointId: a.string().required(),
      collectionPointName: a.string().required(),
      shelterId: a.string(),
      shelterName: a.string(),
      blanketsCount: a.integer().required(),
      jacketsCount: a.integer().required(),
      status: a.enum(['AVAILABLE', 'CLAIMED', 'IN_TRANSIT', 'DELIVERED']),
      claimedBy: a.string(),
      claimedAt: a.string(),
      version: a.integer().default(1),
    })
    .authorization((allow) => [allow.publicApiKey()]),

  ClaimResult: a.customType({
    ok: a.boolean().required(),
    message: a.string().required(),
  }),

  claimBundle: a
    .mutation()
    .arguments({
      bundleId: a.string().required(),
      who: a.string().required(),
    })
    .returns(a.ref('ClaimResult'))
    .handler(a.handler.function(claimBundle))
    .authorization((allow) => [allow.publicApiKey()]),
});

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({
  schema,
  authorizationModes: {
    defaultAuthorizationMode: 'apiKey',
    apiKeyAuthorizationMode: {
      expiresInDays: 30,
    },
  },
});