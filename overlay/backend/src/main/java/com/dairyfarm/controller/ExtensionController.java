package com.dairyfarm.controller;

import com.dairyfarm.dto.*;
import com.dairyfarm.entity.*;
import com.dairyfarm.exception.BadRequestException;
import com.dairyfarm.repository.*;
import com.dairyfarm.security.UserPrincipal;
import com.dairyfarm.service.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api")
@Transactional
public class ExtensionController {

    record Email(@NotBlank @jakarta.validation.constraints.Email String email) {}
    record Reset(@NotBlank String token, @Size(min = 8, max = 72) String password) {}
    record Change(@NotBlank String currentPassword, @Size(min = 8, max = 72) String password) {}

    private static final List<OrderStatus> DELIVERY =
            List.of(OrderStatus.CONFIRMED, OrderStatus.OUT_FOR_DELIVERY, OrderStatus.DELIVERED);

    private final UserRepository users;
    private final RoleRepository roles;
    private final NewsletterRepository newsletter;
    private final ContactMessageRepository messages;
    private final OrderRepository orders;
    private final com.dairyfarm.mapper.OrderMapper orderMapper;
    private final FileStorageService files;
    private final PasswordEncoder encoder;
    private final AuthService auth;
    private final Mailer mailer;
    private final com.dairyfarm.config.AppProperties properties;

    public ExtensionController(UserRepository users, RoleRepository roles, NewsletterRepository newsletter,
            ContactMessageRepository messages, OrderRepository orders, com.dairyfarm.mapper.OrderMapper orderMapper,
            FileStorageService files, PasswordEncoder encoder, AuthService auth, Mailer mailer,
            com.dairyfarm.config.AppProperties properties) {
        this.users = users;
        this.roles = roles;
        this.newsletter = newsletter;
        this.messages = messages;
        this.orders = orders;
        this.orderMapper = orderMapper;
        this.files = files;
        this.encoder = encoder;
        this.auth = auth;
        this.mailer = mailer;
        this.properties = properties;
    }

    @PostMapping("/newsletter")
    public ApiResponse<Void> subscribe(@Valid @RequestBody Email body) {
        String email = body.email().trim().toLowerCase();
        if (!newsletter.existsByEmail(email)) newsletter.save(new NewsletterSubscriber(email));
        return ApiResponse.ok(null);
    }

    @PostMapping("/auth/forgot-password")
    public ApiResponse<Void> forgot(@Valid @RequestBody Email body) {
        users.findByEmailIgnoreCase(body.email().trim()).ifPresent(user -> {
            String token = UUID.randomUUID().toString();
            user.setReset(token, Instant.now().plus(Duration.ofMinutes(30)));
            mailer.send(user.getEmail(), "Reset your password",
                    properties.frontendUrl() + "/reset-password?token=" + token + "." + user.getId());
        });
        return ApiResponse.ok(null);
    }

    @PostMapping("/auth/reset-password")
    public ApiResponse<AuthResponse> reset(@Valid @RequestBody Reset body) {
        String[] parts = body.token().split("\\.");
        User user = parts.length == 2 && parts[1].matches("\\d{1,18}")
                ? users.findById(Long.valueOf(parts[1])).orElse(null) : null;
        if (user == null || !parts[0].equals(user.getResetToken()) || Instant.now().isAfter(user.getResetExpires())) {
            throw new BadRequestException("This link has expired");
        }
        user.setPasswordHash(encoder.encode(body.password()));
        user.setReset(null, null);
        users.flush();
        return ApiResponse.ok(auth.login(new LoginRequest(user.getEmail(), body.password())));
    }

    @PostMapping("/auth/change-password")
    public ApiResponse<Void> change(@Valid @RequestBody Change body, @AuthenticationPrincipal UserPrincipal caller) {
        User user = users.findById(caller.getId()).orElseThrow();
        if (user.getPasswordHash() == null || !encoder.matches(body.currentPassword(), user.getPasswordHash())) {
            throw new BadRequestException("Your current password is incorrect");
        }
        user.setPasswordHash(encoder.encode(body.password()));
        return ApiResponse.ok(null);
    }

    @PutMapping("/users/{id}/roles/{role}")
    @PreAuthorize("hasRole('ADMIN')")
    public ApiResponse<Void> grant(@PathVariable Long id, @PathVariable RoleName role) {
        users.findById(id).orElseThrow().getRoles().add(roles.findByName(role).orElseThrow());
        return ApiResponse.ok(null);
    }

    @DeleteMapping("/users/{id}/roles/{role}")
    @PreAuthorize("hasRole('ADMIN')")
    public ApiResponse<Void> revoke(@PathVariable Long id, @PathVariable RoleName role,
            @AuthenticationPrincipal UserPrincipal caller) {
        if (role == RoleName.ADMIN && caller.getId().equals(id)) {
            throw new BadRequestException("You can't remove your own admin access");
        }
        users.findById(id).orElseThrow().getRoles().removeIf(r -> r.getName() == role);
        return ApiResponse.ok(null);
    }

    @DeleteMapping("/contact/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ApiResponse<Void> deleteMessage(@PathVariable Long id) {
        messages.deleteById(id);
        return ApiResponse.ok(null);
    }

    @PostMapping("/uploads")
    @PreAuthorize("hasRole('ADMIN')")
    public ApiResponse<String> upload(@RequestParam("file") MultipartFile file) {
        return ApiResponse.ok(files.storeImage(file));
    }

    @GetMapping("/delivery/orders")
    public ApiResponse<List<OrderDto>> deliveries() {
        return ApiResponse.ok(orders.findByStatusInOrderByCreatedAtDesc(DELIVERY).stream().map(orderMapper::toDto).toList());
    }

    @PutMapping("/delivery/orders/{id}/status")
    public ApiResponse<OrderDto> move(@PathVariable Long id, @Valid @RequestBody OrderStatusRequest body) {
        var order = orders.findById(id).orElseThrow();
        boolean allowed = (order.getStatus() == OrderStatus.CONFIRMED && body.status() == OrderStatus.OUT_FOR_DELIVERY)
                || (order.getStatus() == OrderStatus.OUT_FOR_DELIVERY && body.status() == OrderStatus.DELIVERED);
        if (!allowed) throw new BadRequestException("That status change is not allowed");
        order.setStatus(body.status());
        return ApiResponse.ok(orderMapper.toDto(order));
    }
}
