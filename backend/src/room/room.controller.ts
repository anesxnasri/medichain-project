import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards, Request, UnauthorizedException } from '@nestjs/common';
import { RoomService } from './room.service';
import { CreateRoomDto } from './dto/create-room.dto';
import { UpdateRoomDto } from './dto/update-room.dto';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';

@Controller('admin/rooms')
@UseGuards(RolesGuard)
@Roles('HOSPITAL_ADMIN', 'ASSISTANT')
export class RoomController {
  constructor(private readonly roomService: RoomService) { }

  @Post()
  async create(@Body() createRoomDto: CreateRoomDto, @Request() req: any) {
    const hospitalId = req.user?.hospitalId;
    if (!hospitalId) {
      throw new UnauthorizedException("Missing hospital context");
    }
    return this.roomService.create({
      ...createRoomDto,
      hospitalId,
    });
  }

  @Get()
  async findAll(@Request() req: any) {
    const hospitalId = req.user?.hospitalId;
    return this.roomService.findAll(hospitalId);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.roomService.findOne(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() updateRoomDto: UpdateRoomDto) {
    return this.roomService.update(id, updateRoomDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.roomService.remove(id);
  }
}
