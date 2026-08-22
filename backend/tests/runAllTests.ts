import { runBillingTests } from './billing.test';
import { runConnectorsTests } from './connectors.test';
import { runCryptoTests } from './crypto.test';
import { runInterpolatorTests } from './interpolator.test';
import { runToposortTests } from './toposort.test';

async function runAll() {
  console.log('================================================================');
  console.log('⚡ AUTOFORGE DISTRIBUTED ENGINE: AUTOMATED VERIFICATION SUITE');
  console.log('================================================================');

  const startTime = Date.now();
  let totalFailed = 0;

  try {
    await runCryptoTests();
    await runToposortTests();
    await runInterpolatorTests();
    await runConnectorsTests();
    await runBillingTests();

    const duration = Date.now() - startTime;
    console.log('\n================================================================');
    console.log(`🎉 ALL 5 TEST SUITES PASSED IN ${duration}ms WITH 0 FAILURES`);
    console.log('================================================================\n');
  } catch (err) {
    totalFailed++;
    console.error('\n❌ Test Suite Failed:', err);
    process.exit(1);
  }
}

runAll();
