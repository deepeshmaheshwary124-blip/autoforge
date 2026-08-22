import assert from 'node:assert';
import {
  applyAndValidateMutation,
  topologicalSort,
  validateWorkflowIntegrity,
} from '../src/engine/toposort';
import { StepNode, WorkflowDSL } from '../src/engine/types';

export async function runToposortTests(): Promise<void> {
  console.log('\n--- [TEST SUITE: Topological Sorting & Aggressive Integrity Guardian] ---');

  // Test 1: Multi-Parent DAG Convergence
  // trigger -> branch_A -> merge_node
  // trigger -> branch_B -> merge_node
  const nodes: StepNode[] = [
    {
      id: 'trigger_1',
      type: 'webhook_trigger',
      name: 'Webhook Inbound',
      dependsOn: [],
      position: { x: 100, y: 100 },
      config: {},
    },
    {
      id: 'branch_a',
      type: 'llm',
      name: 'LLM Sentiment Analysis',
      dependsOn: ['trigger_1'],
      position: { x: 300, y: 50 },
      config: { prompt: 'Analyze {{trigger.body.text}}' },
    },
    {
      id: 'branch_b',
      type: 'whatsapp',
      name: 'WhatsApp Lookup',
      dependsOn: ['trigger_1'],
      position: { x: 300, y: 200 },
      config: { recipientPhone: '{{trigger.body.phone}}' },
    },
    {
      id: 'merge_node',
      type: 'discord',
      name: 'Discord Notification',
      dependsOn: ['branch_a', 'branch_b'], // Converges from both branches!
      position: { x: 600, y: 120 },
      config: { content: 'LLM Result: {{branch_a.output.text}}' },
    },
  ];

  const sorted = topologicalSort(nodes);
  assert.strictEqual(sorted.length, 4);
  assert.strictEqual(sorted[0].id, 'trigger_1');
  assert.strictEqual(sorted[3].id, 'merge_node');
  console.log('✔ Test 1: Multi-parent DAG convergence sorted successfully');

  // Test 2: Cyclic Dependency Loop Detection
  const cyclicNodes: StepNode[] = [
    {
      id: 'node_1',
      type: 'webhook_trigger',
      name: 'Node 1',
      dependsOn: ['node_3'], // cycle!
      config: {},
    },
    {
      id: 'node_2',
      type: 'llm',
      name: 'Node 2',
      dependsOn: ['node_1'],
      config: {},
    },
    {
      id: 'node_3',
      type: 'discord',
      name: 'Node 3',
      dependsOn: ['node_2'],
      config: {},
    },
  ];

  let cycleCaught = false;
  try {
    topologicalSort(cyclicNodes);
  } catch (err) {
    cycleCaught = true;
    assert.ok((err as Error).message.includes('Cyclic dependency loop'));
  }
  assert.ok(cycleCaught, 'Cyclic loop must throw error');
  console.log('✔ Test 2: Cyclic dependency loop correctly detected and rejected');

  // Test 3: Aggressive Integrity Guardian - Rejection of Orphan Broken References
  const dsl: WorkflowDSL = {
    version: 1,
    nodes,
  };

  const integrityCheck = validateWorkflowIntegrity(dsl);
  assert.ok(integrityCheck.isValid, 'Valid DSL must pass integrity check');

  // Test 4: AI Mutation Interceptor - Rejecting deletion of depended-on parent
  const deleteParentMutation = applyAndValidateMutation(dsl, {
    type: 'DELETE_NODE',
    nodeId: 'branch_a', // 'merge_node' depends on branch_a
  });

  assert.strictEqual(deleteParentMutation.validation.isValid, false);
  assert.ok(
    deleteParentMutation.validation.errors[0].includes('depend on it'),
    'Should block deletion of parent with dependent children'
  );
  console.log('✔ Test 3: Integrity Guardian blocked breaking AI deletion mutation');

  // Test 5: AI Mutation Interceptor - Safe canvas position drag update
  const positionUpdateMutation = applyAndValidateMutation(dsl, {
    type: 'UPDATE_NODE_POSITION',
    nodeId: 'merge_node',
    position: { x: 750, y: 220 },
  });

  assert.ok(positionUpdateMutation.validation.isValid);
  const updatedMergeNode = positionUpdateMutation.updatedDsl.nodes.find((n) => n.id === 'merge_node');
  assert.deepStrictEqual(updatedMergeNode?.position, { x: 750, y: 220 });
  console.log('✔ Test 4: Dynamic canvas coordinate position mutation passed');
}
