export { Task, Status, List };

declare global {
    type View = 'list' | 'table' | 'board' | 'calendar';
    type CalendarRange = 'month' | 'week' | 'day';
    type ListType = 'simple' | 'table' | '';

    interface Task {
        userId?: string;
        name: string;
        status?: string;
        id?: string;
        /** When work begins. Null once cleared. */
        startDate?: string | null;
        dueDate?: string | null;
        listId?: string;
        list?: List;
        desc?: string;
        edit?: boolean;
        selected?: boolean;
        color?: string;
        priorityLev?: string;
        /** Task type: a built-in value from DEFAULT_TASK_TYPES or a custom name. */
        type?: string | null;
        order?: number | null;
        githubBranchName?: string;
        githubRepo?: string;
        githubLink?: string;
        githubPrLink?: string;
        vercelProjectId?: string;
        vercelDeploymentUrl?: string;
        vercelDeploymentStatus?: string;
        links?: {
            id?: string;
            title: string;
            url: string;
        }[];
        parentId?: string;
        subtasks?: Task[];
        attachments?: {
            id: ObjectId;
            attachmentId: string;
            filename: string;
            originalName: string;
            mimeType: string;
            size: number;
            uploadedAt: Date;
        }[];
        notificationDateTime?: string | Date;
        notificationSent?: boolean;
        createdAt?: string;
        updatedAt?: string;
    }

    interface Status {
        name: string;
        color: string;
        todos?: Task[];
        Edit?: boolean;
    }

    interface List {
        name: string;
        todos?: Task[];
        id?: string;
        image?: string;
        listType: ListType;
        icon?: string;
        /** Open top-level todos, from GET /api/lists. */
        openCount?: number;
        githubRepo?: string;
        defaultView?: View;
        defaultSort?: SortValue;
    }

    interface listsState {
        lists: List[];
        currentList: List;
        newList: List;
        currentTodo: Task;
        todos?: Task[];
        todaysTodos: Task[];
        overdueTodos: Task[];
        recentTodos: Task[];
        /** Tasks with a day in calendarRange, from every list. */
        calendarTodos: Task[];
        calendarRange: { start: string; end: string } | null;
        view: View;
        newTodo: Task;
        panelOpen: boolean;
    }

    type SortValue = 'default' | 'priority' | 'dueDate';

    interface SortOption {
        text: string;
        value: SortValue;
    }

    type SortOptions = SortOption[];

    interface Settings {
        statuses: Status[];
        defaultSortOption: SortOptions;
    }

    export interface PwaInjection {
        /**
         * @deprecated use `isPWAInstalled` instead
         */
        isInstalled: boolean;
        /**
         * From version v0.3.5+.
         */
        isPWAInstalled: Ref<boolean>;
        showInstallPrompt: Ref<boolean>;
        cancelInstall: () => void;
        install: () => Promise<void>;
        swActivated: Ref<boolean>;
        registrationError: Ref<boolean>;
        offlineReady: Ref<boolean>;
        needRefresh: Ref<boolean>;
        updateServiceWorker: (reloadPage?: boolean | undefined) => Promise<void>;
        cancelPrompt: () => Promise<void>;
        getSWRegistration: () => ServiceWorkerRegistration | undefined;
    }

    export interface PendingChange {
        id: string | number;
        action: string;
        endpoint: string;
        method: string;
        data: any;
        timestamp: number;
        synced: boolean;
        retryCount: number;
        syncedAt?: number;
        tempId?: string;
        listId?: string;
        todoId?: string;
        optimisticUpdate?: OptimisticUpdate;
    }

    export interface OptimisticUpdate {
        type: 'list' | 'todo' | 'delete_list' | 'delete_todo';
        tempId?: string;
        id?: string;
        listId?: string;
        todoId?: string;
        list?: any;
        todo?: any;
        index?: number;
        updates?: any;
    }

    declare module '#app' {
        interface NuxtApp {
            $pwa: UnwrapNestedRefs<PwaInjection>;
        }
    }
}
