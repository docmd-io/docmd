// Minimal echo worker for pool tests.
import { parentPort } from 'node:worker_threads';

parentPort.on('message', async (task) => {
  const { payload } = task;
  const taskId = task.id; // pool convention: WorkerTask.id
  try {
    if (payload?.type === 'echo') {
      parentPort.postMessage({ taskId, success: true, data: { value: payload.value } });
    } else {
      parentPort.postMessage({ taskId, success: false, error: `unknown task type: ${payload?.type}` });
    }
  } catch (err) {
    parentPort.postMessage({ taskId, success: false, error: String(err?.message || err) });
  }
});
