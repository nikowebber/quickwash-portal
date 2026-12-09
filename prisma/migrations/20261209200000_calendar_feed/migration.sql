-- Private calendar feed link per person (Google Calendar / Apple Calendar subscription)
ALTER TABLE "User" ADD COLUMN "calendarToken" TEXT;
CREATE UNIQUE INDEX "User_calendarToken_key" ON "User"("calendarToken");
