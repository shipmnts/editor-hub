export type LoadedExample = {
    id: string;
    at: number;
    recorded: boolean;
};
export declare const startExample: (id: string, historyIndex: number) => LoadedExample;
export declare function trackExample(loaded: LoadedExample | null, historyIndex: number): LoadedExample | null;
