import pytest

PATHS = ["/api/health", "/api/meta"]


@pytest.mark.parametrize("path", PATHS)
def test_responses_carry_the_content_security_policy(make_data_dir, client_for, path) -> None:
    response = client_for(make_data_dir()).get(path)
    policy = response.headers["content-security-policy"]
    assert "default-src 'self'" in policy
    assert "script-src 'self'" in policy
    assert "unsafe-inline" not in policy
    assert "unsafe-eval" not in policy
    assert response.headers["x-content-type-options"] == "nosniff"


def test_policy_allows_no_other_origin(make_data_dir, client_for) -> None:
    policy = client_for(make_data_dir()).get("/api/health").headers["content-security-policy"]
    assert "http" not in policy
    assert "*" not in policy
