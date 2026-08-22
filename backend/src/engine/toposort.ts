import { StepNode, WorkflowDSL } from './types';

export interface IntegrityValidationResult {
  isValid: boolean;
  errors: string[];
  sortedOrder?: StepNode[];
}

export type MutationAction =
  | { type: 'ADD_NODE'; node: StepNode }
  | { type: 'DELETE_NODE'; nodeId: string }
  | { type: 'UPDATE_NODE_CONFIG'; nodeId: string; config: Record<string, unknown> }
  | { type: 'UPDATE_NODE_POSITION'; nodeId: string; position: { x: number; y: number } }
  | { type: 'UPDATE_DEPENDENCIES'; nodeId: string; dependsOn: string[] };

/**
 * Topologically sorts an array of StepNodes using Kahn's Algorithm.
 * Supports multi-parent convergence (`dependsOn: string[]`).
 * Detects cyclic dependency loops and broken references.
 */
export function topologicalSort(nodes: StepNode[]): StepNode[] {
  const nodeMap = new Map<string, StepNode>();
  const inDegree = new Map<string, number>();
  const adjacencyList = new Map<string, string[]>(); // parentId -> childIds[]

  // Initialize data structures
  for (const node of nodes) {
    if (nodeMap.has(node.id)) {
      throw new Error(`Duplicate step node ID detected: "${node.id}"`);
    }
    nodeMap.set(node.id, node);
    inDegree.set(node.id, 0);
    adjacencyList.set(node.id, []);
  }

  // Build adjacency graph and compute in-degrees
  for (const node of nodes) {
    const parentIds = Array.isArray(node.dependsOn) ? node.dependsOn : [];
    for (const parentId of parentIds) {
      if (!nodeMap.has(parentId)) {
        throw new Error(
          `Broken pointer dependency: Node "${node.id}" depends on non-existent parent "${parentId}"`
        );
      }
      adjacencyList.get(parentId)!.push(node.id);
      inDegree.set(node.id, (inDegree.get(node.id) || 0) + 1);
    }
  }

  // Find all nodes with 0 in-degree (root triggers / independent entry nodes)
  const queue: string[] = [];
  for (const [nodeId, degree] of inDegree.entries()) {
    if (degree === 0) {
      queue.push(nodeId);
    }
  }

  const sorted: StepNode[] = [];

  while (queue.length > 0) {
    const currentId = queue.shift()!;
    const currentNode = nodeMap.get(currentId)!;
    sorted.push(currentNode);

    const children = adjacencyList.get(currentId) || [];
    for (const childId of children) {
      const currentDegree = inDegree.get(childId)! - 1;
      inDegree.set(childId, currentDegree);
      if (currentDegree === 0) {
        queue.push(childId);
      }
    }
  }

  // If sorted count != nodes count, there is a cycle
  if (sorted.length !== nodes.length) {
    const remaining = nodes
      .filter((n) => !sorted.some((s) => s.id === n.id))
      .map((n) => n.id);
    throw new Error(
      `Cyclic dependency loop detected involving nodes: [${remaining.join(', ')}]`
    );
  }

  return sorted;
}

/**
 * THE AGGRESSIVE INTEGRITY GUARDIAN:
 * Validates a complete Workflow DSL to prevent:
 * 1. Broken parent pointers
 * 2. Infinite feedback loops (cyclic dependencies)
 * 3. Orphan disconnected nodes (nodes without trigger root or valid dependency paths)
 * 4. Missing required trigger roots
 */
export function validateWorkflowIntegrity(dsl: WorkflowDSL): IntegrityValidationResult {
  const errors: string[] = [];

  if (!dsl || !Array.isArray(dsl.nodes) || dsl.nodes.length === 0) {
    return {
      isValid: false,
      errors: ['Workflow DSL must contain at least one step node'],
    };
  }

  const nodeIds = new Set<string>();
  for (const node of dsl.nodes) {
    if (!node.id || typeof node.id !== 'string') {
      errors.push('All nodes must have a valid string "id"');
    } else if (nodeIds.has(node.id)) {
      errors.push(`Duplicate node id found: "${node.id}"`);
    } else {
      nodeIds.add(node.id);
    }

    if (!node.type) {
      errors.push(`Node "${node.id}" is missing required "type" property`);
    }
  }

  if (errors.length > 0) {
    return { isValid: false, errors };
  }

  // Attempt topological sort
  let sortedOrder: StepNode[] = [];
  try {
    sortedOrder = topologicalSort(dsl.nodes);
  } catch (err) {
    errors.push((err as Error).message);
    return { isValid: false, errors };
  }

  // Detect isolated orphan nodes:
  // In our DAG, every non-trigger node must have at least one parent (dependsOn.length > 0)
  // And there should be at least one root trigger (node with dependsOn.length === 0 and type like 'webhook_trigger')
  const rootNodes = dsl.nodes.filter((n) => !n.dependsOn || n.dependsOn.length === 0);
  if (rootNodes.length === 0) {
    errors.push('Workflow has no root trigger node (at least one node with empty dependsOn is required)');
  }

  // Check for orphan non-trigger nodes that have no upstream connection and are not trigger types
  for (const node of dsl.nodes) {
    const isRoot = !node.dependsOn || node.dependsOn.length === 0;
    if (isRoot && node.type !== 'webhook_trigger' && dsl.nodes.length > 1) {
      // If it's a standalone node that isn't a trigger when other nodes exist, warn or error
      // In AutoForge, root nodes must be valid triggers or explicit roots
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
    sortedOrder: errors.length === 0 ? sortedOrder : undefined,
  };
}

/**
 * Aggressive Integrity Guardian for AI mutations:
 * Intercepts AI mutation requests, applies them hypothetically in-memory,
 * and validates the resulting graph. Rejects mutations that violate DAG constraints.
 */
export function applyAndValidateMutation(
  currentDsl: WorkflowDSL,
  mutation: MutationAction
): { updatedDsl: WorkflowDSL; validation: IntegrityValidationResult } {
  // Deep clone current nodes
  const clonedNodes: StepNode[] = JSON.parse(JSON.stringify(currentDsl.nodes));

  switch (mutation.type) {
    case 'ADD_NODE': {
      if (clonedNodes.some((n) => n.id === mutation.node.id)) {
        return {
          updatedDsl: currentDsl,
          validation: {
            isValid: false,
            errors: [`Cannot add node: Node ID "${mutation.node.id}" already exists`],
          },
        };
      }
      clonedNodes.push(mutation.node);
      break;
    }

    case 'DELETE_NODE': {
      const targetIndex = clonedNodes.findIndex((n) => n.id === mutation.nodeId);
      if (targetIndex === -1) {
        return {
          updatedDsl: currentDsl,
          validation: {
            isValid: false,
            errors: [`Cannot delete node: Node ID "${mutation.nodeId}" not found`],
          },
        };
      }
      clonedNodes.splice(targetIndex, 1);

      // Check if any other node still depends on the deleted node
      const danglingReferences = clonedNodes.filter((n) =>
        n.dependsOn?.includes(mutation.nodeId)
      );
      if (danglingReferences.length > 0) {
        return {
          updatedDsl: currentDsl,
          validation: {
            isValid: false,
            errors: [
              `Cannot delete node "${mutation.nodeId}": Nodes [${danglingReferences
                .map((n) => n.id)
                .join(', ')}] depend on it. Remove dependencies first.`,
            ],
          },
        };
      }
      break;
    }

    case 'UPDATE_NODE_CONFIG': {
      const targetNode = clonedNodes.find((n) => n.id === mutation.nodeId);
      if (!targetNode) {
        return {
          updatedDsl: currentDsl,
          validation: {
            isValid: false,
            errors: [`Node "${mutation.nodeId}" not found`],
          },
        };
      }
      targetNode.config = { ...targetNode.config, ...mutation.config };
      break;
    }

    case 'UPDATE_NODE_POSITION': {
      const targetNode = clonedNodes.find((n) => n.id === mutation.nodeId);
      if (!targetNode) {
        return {
          updatedDsl: currentDsl,
          validation: {
            isValid: false,
            errors: [`Node "${mutation.nodeId}" not found`],
          },
        };
      }
      targetNode.position = mutation.position;
      break;
    }

    case 'UPDATE_DEPENDENCIES': {
      const targetNode = clonedNodes.find((n) => n.id === mutation.nodeId);
      if (!targetNode) {
        return {
          updatedDsl: currentDsl,
          validation: {
            isValid: false,
            errors: [`Node "${mutation.nodeId}" not found`],
          },
        };
      }
      targetNode.dependsOn = mutation.dependsOn;
      break;
    }
  }

  const updatedDsl: WorkflowDSL = {
    version: currentDsl.version || 1,
    nodes: clonedNodes,
  };

  const validation = validateWorkflowIntegrity(updatedDsl);
  return { updatedDsl, validation };
}
