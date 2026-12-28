/** @internal Only the operations shared by Web and mini-game workers. */
export interface IWorker {
    postMessage(message: any): void;
    terminate(): void;
}

/** @internal Platforms can supply a shared entry script for independent workers. */
export class WorkerFactory {
    static scriptPath: string;

    static create: (script: string | URL, receive: (data: any) => void, failed: () => void) => IWorker =
        typeof Worker !== "function" ? null : (script, receive, failed) => {
            const worker = new Worker(script);
            worker.onmessage = event => receive(event.data);
            worker.onerror = worker.onmessageerror = failed;
            return worker;
        };
}
