import { Body, Controller, Get, Post, Request } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthService, LoginBody, RefreshBody } from './auth.service';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @ApiOperation({ summary: 'Вход по паролю' })
  login(@Body() body: LoginBody) {
    return this.authService.login(body.username, body.password);
  }

  @Post('refresh')
  @ApiOperation({ summary: 'Обновление access-токена' })
  refresh(@Body() body: RefreshBody) {
    return this.authService.refresh(body.refreshToken);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Текущий пользователь' })
  me(@Request() req: { user?: unknown }) {
    return this.authService.me(req.user as { id: string } | undefined);
  }
}
