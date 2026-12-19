import { defineFunction } from '@aws-amplify/backend';

export const claimBundle = defineFunction({
  name: 'claim-bundle',
  entry: './handler.ts',
  resourceGroupName: 'data',
});