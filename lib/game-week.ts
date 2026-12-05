/** ESPN restarts bowl week numbering at one; the model stores it as 30 + week. */
export const gameWeekLabel=(week:number)=>week>=30?(week===31?'Postseason':`Postseason ${week-30}`):`Week ${week}`;
