-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "EchoEntry" (
    "key" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "statusCode" INTEGER,

    CONSTRAINT "EchoEntry_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "Payload" (
    "key" TEXT NOT NULL,
    "data" JSONB NOT NULL,

    CONSTRAINT "Payload_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "LogEntry" (
    "id" SERIAL NOT NULL,
    "app" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "content" JSONB,
    "timestamp" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,

    CONSTRAINT "LogEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HopTarget" (
    "id" SERIAL NOT NULL,
    "alias" TEXT NOT NULL,
    "baseUrl" TEXT NOT NULL,

    CONSTRAINT "HopTarget_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "HopTarget_alias_key" ON "HopTarget"("alias");

