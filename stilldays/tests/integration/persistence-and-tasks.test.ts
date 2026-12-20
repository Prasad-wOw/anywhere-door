import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/database";
import { DEFAULT_WALLPAPER_PACKS } from "@/lib/default-packs";
import { usePackStore } from "@/stores/pack-store";
import { usePreferenceStore } from "@/stores/preference-store";
import { useTaskStore } from "@/stores/task-store";

describe("Local persistence, packs, and tasks integration", () => {
  beforeEach(async () => {
    await db.tasks.clear();
    await db.packs.clear();
    await db.imageAssets.clear();
    await db.customHolidays.clear();
    await db.preferences.clear();
    useTaskStore.setState({ tasks: [], customHolidays: [], loaded: false });
    usePackStore.setState({ customPacks: [], loaded: false });
  });

  it("provides all four complete default cultural packs with 12 months each", () => {
    expect(DEFAULT_WALLPAPER_PACKS).toHaveLength(4);
    for (const pack of DEFAULT_WALLPAPER_PACKS) {
      expect(pack.status).toBe("complete");
      expect(Object.keys(pack.wallpapers)).toHaveLength(12);
    }
  });

  it("creates, completes, updates, deletes, and persists tasks across pack switches", async () => {
    const taskStore = useTaskStore.getState();
    const prefStore = usePreferenceStore.getState();

    const created = await taskStore.addTask({
      date: "2026-12-05",
      title: "Draft Stilldays gallery notes",
      priority: "high",
    });

    expect(created.date).toBe("2026-12-05");
    expect(useTaskStore.getState().getTasksForDate("2026-12-05")).toHaveLength(1);

    // Switch packs and years — tasks must remain intact!
    prefStore.setActivePack("pack-japanese-invalid-or-european");
    prefStore.setActivePack("pack-european-heritage");
    prefStore.setSelectedMonthYear(0, 2027);

    // Simulate reload from IndexedDB
    useTaskStore.setState({ tasks: [], loaded: false });
    await useTaskStore.getState().loadTasks();

    const reloaded = useTaskStore.getState().getTasksForDate("2026-12-05");
    expect(reloaded).toHaveLength(1);
    expect(reloaded[0].title).toBe("Draft Stilldays gallery notes");

    await useTaskStore.getState().toggleTaskComplete(reloaded[0].id);
    expect(useTaskStore.getState().tasks[0].completed).toBe(true);

    await useTaskStore.getState().updateTask(reloaded[0].id, { title: "Updated note" });
    expect(useTaskStore.getState().tasks[0].title).toBe("Updated note");

    await useTaskStore.getState().deleteTask(reloaded[0].id);
    expect(useTaskStore.getState().getTasksForDate("2026-12-05")).toHaveLength(0);
  });

  it("creates, duplicates, updates, and deletes custom packs in IndexedDB", async () => {
    const packStore = usePackStore.getState();
    const draft = await packStore.createCustomPack({
      name: "Monsoon Studies",
      description: "Rain studies",
    });

    expect(draft.status).toBe("draft");

    // Reload from IndexedDB
    usePackStore.setState({ customPacks: [], loaded: false });
    await usePackStore.getState().loadPacks();
    expect(usePackStore.getState().customPacks).toHaveLength(1);
    expect(usePackStore.getState().customPacks[0].name).toBe("Monsoon Studies");

    const duplicated = await usePackStore.getState().duplicatePack(draft.id);
    expect(duplicated.name).toBe("Monsoon Studies (Copy)");
    expect(usePackStore.getState().customPacks).toHaveLength(2);

    await usePackStore.getState().deleteCustomPack(draft.id);
    expect(usePackStore.getState().customPacks).toHaveLength(1);
  });
});
