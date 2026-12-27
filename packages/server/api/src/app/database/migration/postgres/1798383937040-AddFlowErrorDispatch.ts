import { QueryRunner } from 'typeorm'
import { Migration } from '../../migration'

export class AddFlowErrorDispatch1798383937040 implements Migration {
    name = 'AddFlowErrorDispatch1798383937040'
    breaking = false
    release = '2.0.0'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE "flow_error_dispatch" (
                "id" character varying(21) NOT NULL,
                "created" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updated" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "sourceRunId" character varying(21) NOT NULL,
                "generation" integer NOT NULL,
                "projectId" character varying(21) NOT NULL,
                "handlerExternalId" character varying NOT NULL,
                "event" jsonb NOT NULL,
                "state" character varying NOT NULL,
                "diagnostic" character varying,
                "nextAttempt" TIMESTAMP WITH TIME ZONE,
                "attempts" integer NOT NULL DEFAULT '0',
                CONSTRAINT "PK_74a211875a343f76b19a7c5b7b9" PRIMARY KEY ("id")
            )
        `)
        await queryRunner.query(`
            CREATE UNIQUE INDEX "idx_flow_error_occurrence" ON "flow_error_dispatch" ("sourceRunId", "generation")
        `)
        await queryRunner.query(`
            CREATE INDEX "idx_flow_error_due" ON "flow_error_dispatch" ("nextAttempt")
            WHERE "nextAttempt" IS NOT NULL
        `)
        await queryRunner.query(`
            ALTER TABLE "flow_version"
            ADD "errorHandlerExternalId" character varying
        `)
        await queryRunner.query(`
            ALTER TABLE "flow_run"
            ADD "retryGeneration" integer NOT NULL DEFAULT '0'
        `)
        await queryRunner.query(`
            ALTER TABLE "flow_error_dispatch"
            ADD CONSTRAINT "fk_flow_error_source" FOREIGN KEY ("sourceRunId") REFERENCES "flow_run"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `)
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            ALTER TABLE "flow_error_dispatch" DROP CONSTRAINT "fk_flow_error_source"
        `)
        await queryRunner.query(`
            ALTER TABLE "flow_run" DROP COLUMN "retryGeneration"
        `)
        await queryRunner.query(`
            ALTER TABLE "flow_version" DROP COLUMN "errorHandlerExternalId"
        `)
        await queryRunner.query(`
            DROP INDEX "public"."idx_flow_error_due"
        `)
        await queryRunner.query(`
            DROP INDEX "public"."idx_flow_error_occurrence"
        `)
        await queryRunner.query(`
            DROP TABLE "flow_error_dispatch"
        `)
    }

}
