package com.playstats.auth;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.playstats.auth.AuthDtos.AuthResponse;
import com.playstats.auth.AuthDtos.LoginRequest;
import com.playstats.auth.AuthDtos.RegisterRequest;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;

@RestController
@Tag(name = "Auth", description = "Register and log in to get a JWT")
@RequestMapping("/api/auth")
public class AuthController {

	private final AuthService authService;

	public AuthController(AuthService authService) {
		this.authService = authService;
	}

	@Operation(summary = "Create a player account", description = "Returns a JWT, so the player is logged in right away.")
	@ApiResponse(responseCode = "201", description = "Account created")
	@ApiResponse(responseCode = "400", description = "Invalid username, email or password")
	@ApiResponse(responseCode = "409", description = "Username or email already taken")
	@ApiResponse(responseCode = "429", description = "Too many new accounts from this IP; see Retry-After")
	@PostMapping("/register")
	@ResponseStatus(HttpStatus.CREATED)
	public AuthResponse register(@Valid @RequestBody RegisterRequest request, HttpServletRequest httpRequest) {
		return authService.register(request, httpRequest.getRemoteAddr());
	}

	@Operation(summary = "Log in", description = "Username is case-insensitive.")
	@ApiResponse(responseCode = "200", description = "Logged in")
	@ApiResponse(responseCode = "401", description = "Wrong username or password")
	@ApiResponse(responseCode = "429", description = "Too many login attempts from this IP; see Retry-After")
	@PostMapping("/login")
	public AuthResponse login(@Valid @RequestBody LoginRequest request, HttpServletRequest httpRequest) {
		return authService.login(request, httpRequest.getRemoteAddr());
	}

}
