-- CreateTable
CREATE TABLE "CopilotUser" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "githubToken" TEXT NOT NULL,
    "copilotToken" TEXT NOT NULL,
    "expiresAt" BIGINT NOT NULL,
    "refreshIn" BIGINT NOT NULL,

    CONSTRAINT "CopilotUser_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CopilotUser_email_key" ON "CopilotUser"("email");

-- CreateIndex
CREATE UNIQUE INDEX "CopilotUser_githubToken_key" ON "CopilotUser"("githubToken");

-- CreateIndex
CREATE UNIQUE INDEX "CopilotUser_copilotToken_key" ON "CopilotUser"("copilotToken");

-- AddForeignKey
ALTER TABLE "CopilotUser" ADD CONSTRAINT "CopilotUser_email_fkey" FOREIGN KEY ("email") REFERENCES "User"("email") ON DELETE RESTRICT ON UPDATE CASCADE;
