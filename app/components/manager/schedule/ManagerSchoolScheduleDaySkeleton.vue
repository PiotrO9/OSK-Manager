<template>
    <div role="status" aria-label="Ładowanie dziennego grafiku">
        <div aria-hidden="true" class="space-y-2 md:hidden">
            <div
                v-for="row in 4"
                :key="row"
                class="border-border bg-card flex min-h-12 items-center gap-3 rounded-lg border px-3"
            >
                <UiSkeleton class="h-4 w-20 motion-reduce:animate-none" />
                <UiSkeleton class="h-4 w-28 motion-reduce:animate-none" />
            </div>
        </div>
        <div
            aria-hidden="true"
            class="border-border bg-card hidden overflow-hidden rounded-xl border md:block"
        >
            <div class="grid grid-cols-[4rem_repeat(4,minmax(10rem,1fr))]">
                <div>
                    <div class="h-12 border-b" />
                    <div
                        v-for="row in 12"
                        :key="row"
                        class="h-20 border-b px-2 pt-2"
                    >
                        <UiSkeleton
                            class="h-3 w-9 motion-reduce:animate-none"
                        />
                    </div>
                </div>
                <div v-for="column in 4" :key="column" class="border-l">
                    <div class="flex h-12 items-center justify-center border-b">
                        <UiSkeleton
                            class="h-4 w-24 motion-reduce:animate-none"
                        />
                    </div>
                    <div
                        v-for="row in 12"
                        :key="row"
                        class="border-border/60 h-20 border-b border-dashed"
                    />
                </div>
            </div>
        </div>
    </div>
</template>
