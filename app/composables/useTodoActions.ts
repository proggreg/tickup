/**
 * Composable for common todo actions
 * Provides reusable logic for todo selection, status changes, etc.
 */
export const useTodoActions = () => {
    const listsStore = useListsStore();
    const { mobile } = useDisplay();
    const router = useRouter();

    /** Opens a task on its own page, once it has an id if it was only just added. */
    const selectTodo = async (todo: Task) => {
        listsStore.setCurrentTodo(todo);
        if (!todo.id) {
            const from = router.currentRoute.value;
            try {
                await listsStore.waitForTodoId(todo);
            }
            catch {
                return; // It wasn't saved, so there is no page to open.
            }
            // Don't pull the user back if they went somewhere else meanwhile.
            if (router.currentRoute.value !== from) return;
        }
        router.push(`/todo/${todo.id}`);
    };

    /** Opens a task beside the list: in the side panel, or on its own page on mobile. */
    const openTodo = (todo: Task) => {
        if (mobile.value) {
            selectTodo(todo);
        }
        else {
            listsStore.setCurrentTodo(todo);
            listsStore.panelOpen = true;
        }
    };

    const setTodoStatus = async (todo: Task, status: 'Open' | 'Closed', delay = 0) => {
        return new Promise<void>((resolve) => {
            setTimeout(() => {
                todo.status = status;
                listsStore.updateTodo(todo);
                resolve();
            }, delay);
        });
    };

    const setClosed = (todo: Task, delay = 0) => {
        return setTodoStatus(todo, 'Closed', delay);
    };

    const setOpen = (todo: Task, delay = 0) => {
        return setTodoStatus(todo, 'Open', delay);
    };

    const formatDate = (date: Date | string | undefined): string => {
        if (!date) {
            return '';
        }
        return new Date(date).toLocaleDateString('en-GB');
    };

    return {
        selectTodo,
        openTodo,
        setClosed,
        setOpen,
        setTodoStatus,
        formatDate,
    };
};
