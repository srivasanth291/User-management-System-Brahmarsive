from shared.database import test_connection as current_database


def test_isolated_database_connection():
    assert current_database() == "postgres"


def test_upgrade_existing_users_table():
    from pathlib import Path
    from shared.database import engine

    migration = (Path(__file__).parent / "migrations/001_user_phone.sql").read_text()
    with engine.begin() as connection:
        connection.exec_driver_sql("CREATE TEMPORARY TABLE users (id INTEGER PRIMARY KEY)")
        connection.exec_driver_sql("INSERT INTO pg_temp.users VALUES (1)")
        for _ in range(2):
            connection.exec_driver_sql(migration)
        assert connection.exec_driver_sql("SELECT id, phone FROM pg_temp.users").one() == (1, None)
        connection.exec_driver_sql("DROP TABLE pg_temp.users")


def test_upgrade_preferences_and_invite_permissions():
    from pathlib import Path
    from shared.database import engine

    migration = (Path(__file__).parent / "migrations/002_preferences_and_invite_permissions.sql").read_text()
    with engine.begin() as connection:
        connection.exec_driver_sql("CREATE TEMPORARY TABLE users (id INTEGER PRIMARY KEY)")
        connection.exec_driver_sql("CREATE TEMPORARY TABLE invitations (id INTEGER PRIMARY KEY)")
        connection.exec_driver_sql("INSERT INTO pg_temp.users VALUES (1)")
        connection.exec_driver_sql("INSERT INTO pg_temp.invitations VALUES (1)")
        for _ in range(2):
            connection.exec_driver_sql(migration)
        row = connection.exec_driver_sql("SELECT preferences FROM pg_temp.users").one()[0]
        assert row == {"emailNotifications": True, "courseNotifications": True, "studentNotifications": True}
        inv_perms = connection.exec_driver_sql("SELECT permissions FROM pg_temp.invitations").one()[0]
        assert inv_perms == []
        connection.exec_driver_sql("DROP TABLE pg_temp.invitations")
        connection.exec_driver_sql("DROP TABLE pg_temp.users")


def test_upgrade_token_version():
    from pathlib import Path
    from shared.database import engine

    migration = (Path(__file__).parent / "migrations/003_user_token_version.sql").read_text()
    with engine.begin() as connection:
        connection.exec_driver_sql("CREATE TEMPORARY TABLE users (id INTEGER PRIMARY KEY)")
        connection.exec_driver_sql("INSERT INTO pg_temp.users VALUES (1)")
        for _ in range(2):
            connection.exec_driver_sql(migration)
        tv = connection.exec_driver_sql("SELECT token_version FROM pg_temp.users").one()[0]
        assert tv == 1
        connection.exec_driver_sql("DROP TABLE pg_temp.users")
