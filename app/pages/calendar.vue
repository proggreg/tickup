<script setup lang="ts">
useHead({ title: 'TickUp:Calendar' });

const listsStore = useListsStore();
const route = useRoute();
const router = useRouter();

// Both kept in the URL so that Back from a task returns to the same view.
const date = computed<Date>({
    get: () => parseDayKey(route.query.date) ?? new Date(),
    set: (day) => {
        router.replace({ query: { ...route.query, date: localDayKey(day) } });
    },
});

const range = computed<CalendarRange>({
    get: () => CALENDAR_RANGES.find(r => r === route.query.range) ?? 'month',
    set: (value) => {
        router.replace({ query: { ...route.query, range: value } });
    },
});

// Everything on screen: a month's grid includes days from the months either side.
const bounds = computed(() => daysRange(visibleDays(date.value, range.value)));
const status = ref<'loading' | 'ready' | 'error'>('loading');

async function load() {
    const { start, end } = bounds.value;
    const isCurrent = () => bounds.value.start === start && bounds.value.end === end;
    status.value = 'loading';
    try {
        await listsStore.getCalendarTodos(start, end);
        if (isCurrent()) status.value = 'ready';
    }
    catch {
        if (isCurrent()) status.value = 'error';
    }
}

onMounted(load);
watch(() => [bounds.value.start, bounds.value.end].join(), load);
</script>

<template>
    <div class="overflow-y-auto fill-height flex-grow-1">
        <div class="px-0 pt-0 pb-8 px-md-6 pt-md-6 pb-md-12 w-100">
            <!-- Which day is today depends on the user's timezone, which the server doesn't know. -->
            <ClientOnly>
                <v-alert
                    v-if="status === 'error'"
                    type="error"
                    variant="tonal"
                    data-testid="calendar-error"
                >
                    Your tasks couldn't be loaded.
                    <template #append>
                        <v-btn
                            variant="text"
                            class="text-none"
                            @click="load"
                        >
                            Retry
                        </v-btn>
                    </template>
                </v-alert>
                <div
                    v-else
                    class="d-flex ga-4"
                >
                    <div class="flex-grow-1 overflow-hidden">
                        <v-progress-linear
                            :active="status === 'loading'"
                            indeterminate
                            absolute
                            color="primary"
                            aria-label="Loading tasks"
                        />
                        <Calendar
                            v-model:date="date"
                            v-model:range="range"
                            :tasks="listsStore.calendarTodos"
                        />
                    </div>
                    <v-slide-x-reverse-transition>
                        <TodoPanel
                            v-if="listsStore.panelOpen"
                            @close="listsStore.panelOpen = false"
                        />
                    </v-slide-x-reverse-transition>
                </div>
            </ClientOnly>
        </div>
    </div>
</template>
