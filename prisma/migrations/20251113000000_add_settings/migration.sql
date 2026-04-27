-- CreateTable
CREATE TABLE "Settings" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "preferredGPTSource" TEXT NOT NULL DEFAULT 'Company GPT',
    "preferredLLMMode" TEXT NOT NULL DEFAULT 'Claude Sonnet 4.5',

    CONSTRAINT "Settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Settings_email_key" ON "Settings"("email");

-- AddForeignKey
ALTER TABLE "Settings" ADD CONSTRAINT "Settings_email_fkey" FOREIGN KEY ("email") REFERENCES "User"("email") ON DELETE RESTRICT ON UPDATE CASCADE;
