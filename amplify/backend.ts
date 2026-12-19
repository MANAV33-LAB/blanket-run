import { defineBackend } from '@aws-amplify/backend';
import { data } from './data/resource';
import { claimBundle } from './functions/claim-bundle/resource';

const backend = defineBackend({
  data,
  claimBundle,
});

const bundleTable = backend.data.resources.tables['Bundle'];
bundleTable.grantReadWriteData(backend.claimBundle.resources.lambda);
backend.claimBundle.addEnvironment('BUNDLE_TABLE_NAME', bundleTable.tableName);