import { db } from "@/database";
import type { CustomHoliday, Task } from "@/types";

export async function getAllTasks(): Promise<Task[]> {
  return db.tasks.orderBy("sortOrder").toArray();
}

export async function getTasksByDate(date: string): Promise<Task[]> {
  return db.tasks.where("date").equals(date).sortBy("sortOrder");
}

export async function upsertTask(task: Task): Promise<void> {
  await db.tasks.put(task);
}

export async function upsertTasksBulk(tasks: Task[]): Promise<void> {
  await db.tasks.bulkPut(tasks);
}

export async function deleteTask(id: string): Promise<void> {
  await db.tasks.delete(id);
}

export async function clearAllTasks(): Promise<void> {
  await db.tasks.clear();
}

export async function getAllCustomHolidays(): Promise<CustomHoliday[]> {
  return db.customHolidays.toArray();
}

export async function upsertCustomHoliday(holiday: CustomHoliday): Promise<void> {
  await db.customHolidays.put(holiday);
}

export async function deleteCustomHoliday(id: string): Promise<void> {
  await db.customHolidays.delete(id);
}
