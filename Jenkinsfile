pipeline {
    agent any

    options {
        // Prevent concurrent executions from interfering with each other.
        disableConcurrentBuilds()
    }

    environment {
        CI = 'true'
        // The suite to run: a file name in test-plans/suites/, without .json.
        SUITE_NAME = 'smoke'
    }

    stages {

        stage('Verify Environment') {
            steps {
                echo 'Checking the Jenkins execution environment...'

                bat 'node --version'
                bat 'npm --version'
                bat 'git --version'
            }
        }

        stage('Install Dependencies') {
            steps {
                echo 'Installing dependencies from package-lock.json...'

                bat 'npm ci'
            }
        }

        stage('Install Chrome') {
            steps {
                echo 'Installing Google Chrome for Playwright...'

                bat 'npx playwright install chrome'
            }
        }

        stage('Prepare Test Reports') {
            steps {
                echo 'Removing reports from previous executions...'

                bat '''
@echo off

if exist "reports\\%SUITE_NAME%" rmdir /S /Q "reports\\%SUITE_NAME%"
if exist "test-results" rmdir /S /Q "test-results"
if exist "playwright-report" rmdir /S /Q "playwright-report"

exit /b 0
'''
            }
        }

        stage('Run Suite and Send Notifications') {
            steps {
                // A Jenkins "Secret file" credential holding your .env.local.
                withCredentials([
                    file(
                        credentialsId: 'automation-env-local',
                        variable: 'ENV_FILE'
                    )
                ]) {

                    bat '''
@echo off

echo Loading environment configuration...

copy /Y "%ENV_FILE%" ".env.local" >NUL

if errorlevel 1 (
    echo ERROR: Failed to copy the Jenkins environment configuration.
    exit /b 1
)

echo Executing the %SUITE_NAME% suite...

node --env-file=.env.local scripts\\run-suite.js %SUITE_NAME%

set "SUITE_EXIT_CODE=%ERRORLEVEL%"

del /F /Q ".env.local" >NUL 2>&1

exit /b %SUITE_EXIT_CODE%
'''
                }
            }
        }
    }

    post {
        always {
            echo 'Cleaning up environment configuration...'

            bat '''
@echo off

if exist ".env.local" del /F /Q ".env.local" >NUL 2>&1

exit /b 0
'''

            echo 'Publishing available test results...'

            junit(
                testResults: "reports/${env.SUITE_NAME}/results.xml",
                allowEmptyResults: true
            )

            archiveArtifacts(
                artifacts: "reports/${env.SUITE_NAME}/**,test-results/**,playwright-report/**",
                allowEmptyArchive: true
            )
        }
    }
}