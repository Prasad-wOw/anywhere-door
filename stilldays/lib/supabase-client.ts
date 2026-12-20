import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Task, UserPreferences } from "@/types";

let supabaseInstance: SupabaseClient | null = null;

export function isCloudConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!isCloudConfigured()) return null;
  if (!supabaseInstance) {
    supabaseInstance = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );
  }
  return supabaseInstance;
}

export async function syncTasksToCloud(tasks: Task[]): Promise<{ synced: number; error?: string }> {
  const client = getSupabaseClient();
  if (!client) return { synced: 0, error: "Cloud sync not configured." };
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) return { synced: 0, error: "Sign in to sync tasks." };

  const rows = tasks.map((t) => ({
    id: t.id,
    user_id: user.id,
    date: t.date,
    title: t.title,
    description: t.description ?? null,
    completed: t.completed,
    priority: t.priority,
    due_time: t.dueTime ?? null,
    timezone: t.timezone ?? null,
    subtasks: t.subtasks,
    recurring_rule: t.recurringRule ?? null,
    recurring_series_id: t.recurringSeriesId ?? null,
    sort_order: t.sortOrder,
    created_at: t.createdAt,
    updated_at: t.updatedAt,
    completed_at: t.completedAt ?? null,
  }));

  const { error } = await client.from("tasks").upsert(rows, { onConflict: "id" });
  if (error) return { synced: 0, error: error.message };
  return { synced: rows.length };
}

export async function syncPreferencesToCloud(prefs: UserPreferences): Promise<{ error?: string }> {
  const client = getSupabaseClient();
  if (!client) return { error: "Cloud sync not configured." };
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) return { error: "Sign in to sync preferences." };

  const { error } = await client.from("user_preferences").upsert(
    {
      user_id: user.id,
      payload: prefs,
      updated_at: prefs.updatedAt,
    },
    { onConflict: "user_id" }
  );
  return error ? { error: error.message } : {};
}
